const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const {
  parsePositiveInt,
  parseValidDate,
  VALID_BLOOD_TYPES,
  VALID_URGENCY_LEVELS,
  VALID_COMPONENT_TYPES,
} = require('../../utils/validators');
const { createNotification, notifyBloodBanks } = require('../../services/notification.service');
const { checkAndNotifyLowStock } = require('../inventory/inventory.controller');

async function attachRequestSummaries(requests, db = pool) {
  if (!Array.isArray(requests) || requests.length === 0) return [];
  const requestIds = requests.map((r) => r.id);

  const [resResult, dispResult] = await Promise.all([
    db.query(
      `SELECT ir.*, bb.name AS blood_bank_name
       FROM inventory_reservations ir
       LEFT JOIN blood_banks bb ON ir.blood_bank_id = bb.id
       WHERE ir.request_id = ANY($1)
         AND ir.crossmatch_status = 'compatible'
         AND ir.expires_at > NOW()
       ORDER BY ir.created_at DESC`,
      [requestIds]
    ),
    db.query(
      `SELECT dl.*, bb.name AS blood_bank_name, u.full_name AS dispatched_by_name
       FROM dispatch_logs dl
       LEFT JOIN blood_banks bb ON dl.blood_bank_id = bb.id
       LEFT JOIN users u ON dl.dispatched_by = u.id
       WHERE dl.request_id = ANY($1)
       ORDER BY dl.dispatched_at DESC`,
      [requestIds]
    ),
  ]);

  const resByReq = new Map();
  for (const row of resResult.rows || []) {
    if (!resByReq.has(row.request_id)) resByReq.set(row.request_id, []);
    resByReq.get(row.request_id).push(row);
  }

  const dispByReq = new Map();
  for (const row of dispResult.rows || []) {
    if (!dispByReq.has(row.request_id)) dispByReq.set(row.request_id, []);
    dispByReq.get(row.request_id).push(row);
  }

  return requests.map((reqRow) => {
    const reservations = resByReq.get(reqRow.id) || [];
    const dispatches = dispByReq.get(reqRow.id) || [];
    const unitsReserved = reservations.reduce(
      (sum, r) => sum + (parseFloat(r.units_reserved) || 0),
      0
    );
    return {
      ...reqRow,
      reservations,
      dispatches,
      units_reserved: unitsReserved,
      dispatch_count: dispatches.length,
    };
  });
}

async function createRequest(req, res, next) {
  try {
    const {
      urgency = 'routine',
      patient_name,
      patient_gender,
      diagnosis,
      required_by,
      notes,
      requests,
    } = req.body || {};

    const trimmedPatientName = typeof patient_name === 'string' ? patient_name.trim() : '';
    if (!trimmedPatientName) {
      throw AppError.badRequest('patient_name is required.');
    }

    if (!VALID_URGENCY_LEVELS.includes(urgency)) {
      throw AppError.badRequest('Invalid urgency level.', { valid: VALID_URGENCY_LEVELS });
    }

    const requiredByDate = parseValidDate(required_by);
    if (!requiredByDate) {
      throw AppError.badRequest('Valid required_by timestamp is required.');
    }
    if (requiredByDate.getTime() <= Date.now()) {
      throw AppError.badRequest('required_by cannot be in the past.');
    }

    if (!Array.isArray(requests) || requests.length === 0) {
      throw AppError.badRequest('requests array is required and must not be empty.');
    }

    const aggregatedItems = new Map();
    for (const item of requests) {
      const bloodGroup = item?.blood_group;
      if (!VALID_BLOOD_TYPES.includes(bloodGroup)) {
        throw AppError.badRequest(`Invalid blood_group: ${bloodGroup}`);
      }

      const componentType = item?.component_type || 'Whole Blood';
      if (!VALID_COMPONENT_TYPES.includes(componentType)) {
        throw AppError.badRequest(`Invalid component_type: ${componentType}`, {
          valid: VALID_COMPONENT_TYPES,
        });
      }

      const unitsRequired = parsePositiveInt(item?.units_required);
      if (!unitsRequired || unitsRequired > 50) {
        throw AppError.badRequest('units_required must be an integer between 1 and 50.');
      }

      const key = `${bloodGroup}::${componentType}`;
      const prev = aggregatedItems.get(key);
      const nextTotal = (prev?.units_required || 0) + unitsRequired;
      if (nextTotal > 50) {
        throw AppError.badRequest(
          `Total units_required for ${bloodGroup} (${componentType}) exceeds maximum of 50 units per request.`
        );
      }
      aggregatedItems.set(key, { bloodGroup, componentType, units_required: nextTotal });
    }

    const hospitalQuery = await pool.query(
      'SELECT id, hospital_name FROM hospitals WHERE user_id = $1',
      [req.user.id]
    );
    if (hospitalQuery.rows.length === 0) {
      throw AppError.forbidden('Hospital profile not found.');
    }
    const hospital = hospitalQuery.rows[0];

    const createdRequests = await withTransaction(async (client) => {
      const rows = [];
      for (const { bloodGroup, componentType, units_required } of aggregatedItems.values()) {
        const insertRes = await client.query(
          `INSERT INTO blood_requests (
             hospital_id, blood_group, component_type, units_required, urgency,
             patient_name, patient_gender, diagnosis, required_by, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *`,
          [
            hospital.id,
            bloodGroup,
            componentType,
            units_required,
            urgency,
            trimmedPatientName,
            typeof patient_gender === 'string' && patient_gender.trim() ? patient_gender.trim() : null,
            typeof diagnosis === 'string' && diagnosis.trim() ? diagnosis.trim() : null,
            requiredByDate.toISOString(),
            typeof notes === 'string' && notes.trim() ? notes.trim() : null,
          ]
        );
        rows.push(insertRes.rows[0]);
      }
      return rows;
    });

    const summary = createdRequests
      .map((r) => `${r.units_required}u ${r.blood_group} ${r.component_type || 'Whole Blood'}`)
      .join(', ');
    const notificationType =
      urgency === 'critical'
        ? 'critical_blood_request'
        : urgency === 'urgent'
        ? 'urgent_blood_request'
        : 'new_blood_request';

    await notifyBloodBanks({
      type: notificationType,
      title: `${urgency.toUpperCase()} Blood Request from ${hospital.hospital_name}`,
      message: `${hospital.hospital_name} requested ${summary} for patient ${trimmedPatientName}.`,
      meta: {
        hospital_id: hospital.id,
        urgency,
        request_ids: createdRequests.map((r) => r.id),
      },
    });

    return res.status(201).json({
      requests: createdRequests,
      message: 'Requests created successfully',
    });
  } catch (err) {
    return next(err);
  }
}

async function getHospitalRequests(req, res, next) {
  try {
    const hospitalQuery = await pool.query('SELECT id FROM hospitals WHERE user_id = $1', [
      req.user.id,
    ]);
    if (hospitalQuery.rows.length === 0) {
      throw AppError.notFound('Hospital profile not found.');
    }

    const result = await pool.query(
      'SELECT * FROM blood_requests WHERE hospital_id = $1 ORDER BY created_at DESC',
      [hospitalQuery.rows[0].id]
    );
    const enriched = await attachRequestSummaries(result.rows);

    return res.status(200).json({
      requests: enriched,
      count: enriched.length,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAllRequests(_req, res, next) {
  try {
    const result = await pool.query(
      `SELECT r.*, h.hospital_name, h.city, h.state, h.address
       FROM blood_requests r
       JOIN hospitals h ON r.hospital_id = h.id
       ORDER BY
         CASE r.urgency
           WHEN 'critical' THEN 1
           WHEN 'urgent' THEN 2
           ELSE 3
         END,
         r.created_at ASC`
    );
    const enriched = await attachRequestSummaries(result.rows);

    return res.status(200).json({
      requests: enriched,
      count: enriched.length,
    });
  } catch (err) {
    return next(err);
  }
}

async function getRequestById(req, res, next) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    if (!requestId) {
      throw AppError.badRequest('Invalid request ID.');
    }

    const result = await pool.query(
      `SELECT r.*, h.hospital_name, h.city, h.state, h.address
       FROM blood_requests r
       JOIN hospitals h ON r.hospital_id = h.id
       WHERE r.id = $1`,
      [requestId]
    );
    if (result.rows.length === 0) {
      throw AppError.notFound('Request not found.');
    }

    const bloodReq = result.rows[0];
    if (req.user.role === 'hospital_admin') {
      const hospRes = await pool.query('SELECT id FROM hospitals WHERE user_id = $1', [req.user.id]);
      const hospitalId = hospRes.rows[0]?.id;
      if (!hospitalId || bloodReq.hospital_id !== hospitalId) {
        throw AppError.forbidden('Forbidden. You can only view your own hospital requests.');
      }
    }

    const [enriched] = await attachRequestSummaries([bloodReq]);
    return res.status(200).json({ request: enriched });
  } catch (err) {
    return next(err);
  }
}

async function getRequestDispatches(req, res, next) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    if (!requestId) {
      throw AppError.badRequest('Invalid request ID.');
    }

    const reqRes = await pool.query('SELECT id, hospital_id FROM blood_requests WHERE id = $1', [
      requestId,
    ]);
    if (reqRes.rows.length === 0) {
      throw AppError.notFound('Request not found.');
    }

    if (req.user.role === 'hospital_admin') {
      const hospRes = await pool.query('SELECT id FROM hospitals WHERE user_id = $1', [req.user.id]);
      const hospitalId = hospRes.rows[0]?.id;
      if (!hospitalId || reqRes.rows[0].hospital_id !== hospitalId) {
        throw AppError.forbidden('Forbidden. You can only view dispatches for your own hospital.');
      }
    }

    const [dispRes, resResult] = await Promise.all([
      pool.query(
        `SELECT dl.*, bb.name AS blood_bank_name, bb.address AS blood_bank_address,
                i.blood_type, i.component_type, i.expiry_date,
                u.full_name AS dispatched_by_name
         FROM dispatch_logs dl
         LEFT JOIN blood_banks bb ON dl.blood_bank_id = bb.id
         LEFT JOIN inventory i ON dl.inventory_id = i.id
         LEFT JOIN users u ON dl.dispatched_by = u.id
         WHERE dl.request_id = $1
         ORDER BY dl.dispatched_at DESC`,
        [requestId]
      ),
      pool.query(
        `SELECT ir.*, bb.name AS blood_bank_name
         FROM inventory_reservations ir
         LEFT JOIN blood_banks bb ON ir.blood_bank_id = bb.id
         WHERE ir.request_id = $1
         ORDER BY ir.created_at DESC`,
        [requestId]
      ),
    ]);

    return res.status(200).json({
      dispatches: dispRes.rows,
      reservations: resResult.rows,
    });
  } catch (err) {
    return next(err);
  }
}

async function reserveForRequest(req, res, next) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    if (!requestId) {
      throw AppError.badRequest('Invalid request ID.');
    }

    const unitsToReserve = parsePositiveInt(req.body?.units ?? req.body?.units_to_reserve);
    if (!unitsToReserve) {
      throw AppError.badRequest('units must be a positive integer.');
    }

    const crossmatchNotes =
      typeof req.body?.crossmatch_notes === 'string' && req.body.crossmatch_notes.trim()
        ? req.body.crossmatch_notes.trim()
        : null;

    const reservations = await withTransaction(async (client) => {
      const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [
        req.user.id,
      ]);
      if (bankRes.rows.length === 0) {
        throw AppError.forbidden('Blood bank profile not found.');
      }
      const bloodBankId = bankRes.rows[0].id;

      const reqRes = await client.query('SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE', [
        requestId,
      ]);
      if (reqRes.rows.length === 0) {
        throw AppError.notFound('Request not found.');
      }

      const bloodReq = reqRes.rows[0];
      if (bloodReq.status === 'fulfilled' || bloodReq.status === 'cancelled') {
        throw AppError.conflict(`Request is already ${bloodReq.status}.`);
      }

      if (bloodReq.required_by && new Date(bloodReq.required_by).getTime() < Date.now()) {
        throw AppError.conflict('Request deadline has passed');
      }

      const activeRes = await client.query(
        `SELECT COALESCE(SUM(units_reserved), 0) AS total_reserved
         FROM inventory_reservations
         WHERE request_id = $1 AND crossmatch_status = 'compatible' AND expires_at > NOW()`,
        [requestId]
      );
      const alreadyReserved = parseFloat(activeRes.rows[0]?.total_reserved ?? 0);
      const remainingUnreserved =
        Number(bloodReq.units_required) - Number(bloodReq.units_fulfilled) - alreadyReserved;

      if (unitsToReserve > remainingUnreserved) {
        throw AppError.badRequest(
          `Cannot reserve ${unitsToReserve} unit(s). Remaining unreserved demand is ${Math.max(0, remainingUnreserved)}.`
        );
      }

      const componentType = bloodReq.component_type || 'Whole Blood';
      const invRes = await client.query(
        `SELECT id, units_available, units_reserved
         FROM inventory
         WHERE blood_bank_id = $1
           AND blood_type = $2
           AND component_type = $3
           AND status = 'available'
           AND tti_status = 'cleared'
           AND units_available > 0
           AND expiry_date > CURRENT_DATE
         ORDER BY expiry_date ASC, collection_date ASC
         FOR UPDATE`,
        [bloodBankId, bloodReq.blood_group, componentType]
      );

      const totalAvailable = invRes.rows.reduce(
        (sum, row) => sum + parseFloat(row.units_available),
        0
      );
      if (totalAvailable < unitsToReserve) {
        throw AppError.badRequest(
          `Not enough cleared ${bloodReq.blood_group} ${componentType} inventory. Available: ${totalAvailable}`
        );
      }

      let remaining = unitsToReserve;
      const createdReservations = [];
      for (const row of invRes.rows) {
        if (remaining <= 0) break;

        const available = parseFloat(row.units_available);
        const take = Math.min(available, remaining);
        const newAvailable = available - take;
        const newInvStatus = newAvailable === 0 ? 'reserved' : 'available';

        await client.query(
          `UPDATE inventory
           SET units_available = $1,
               units_reserved = units_reserved + $2,
               status = $3::inventory_status,
               updated_at = NOW()
           WHERE id = $4`,
          [newAvailable, take, newInvStatus, row.id]
        );

        const insRes = await client.query(
          `INSERT INTO inventory_reservations (
             request_id, inventory_id, blood_bank_id, units_reserved,
             crossmatch_status, crossmatch_notes, expires_at, created_by
           )
           VALUES ($1, $2, $3, $4, 'compatible', $5, NOW() + INTERVAL '48 hours', $6)
           RETURNING *`,
          [requestId, row.id, bloodBankId, take, crossmatchNotes, req.user.id]
        );
        createdReservations.push(insRes.rows[0]);
        remaining -= take;
      }

      return createdReservations;
    });

    return res.status(201).json({
      reservations,
      units_reserved: unitsToReserve,
      message: 'Cross-match reservation created (valid 48 hours).',
    });
  } catch (err) {
    return next(err);
  }
}

async function releaseReservation(req, res, next) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    const reservationId = parsePositiveInt(req.params.reservationId);
    if (!requestId || !reservationId) {
      throw AppError.badRequest('Invalid request or reservation ID.');
    }

    const released = await withTransaction(async (client) => {
      const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [
        req.user.id,
      ]);
      if (bankRes.rows.length === 0) {
        throw AppError.forbidden('Blood bank profile not found.');
      }
      const bloodBankId = bankRes.rows[0].id;

      const resQuery = await client.query(
        `SELECT * FROM inventory_reservations
         WHERE id = $1 AND request_id = $2
         FOR UPDATE`,
        [reservationId, requestId]
      );
      if (resQuery.rows.length === 0) {
        throw AppError.notFound('Reservation not found.');
      }

      const reservation = resQuery.rows[0];
      if (reservation.blood_bank_id !== bloodBankId) {
        throw AppError.forbidden('Forbidden. Reservation belongs to another blood bank.');
      }
      if (reservation.crossmatch_status !== 'compatible') {
        throw AppError.conflict(
          `Cannot release reservation with status '${reservation.crossmatch_status}'.`
        );
      }

      const unitsToRelease = parseFloat(reservation.units_reserved);
      await client.query(
        `UPDATE inventory
         SET units_available = units_available + $1,
             units_reserved = GREATEST(0, units_reserved - $1),
             status = CASE
               WHEN status IN ('discarded', 'expired') THEN status
               WHEN expiry_date <= CURRENT_DATE THEN 'expired'::inventory_status
               ELSE 'available'::inventory_status
             END,
             updated_at = NOW()
         WHERE id = $2`,
        [unitsToRelease, reservation.inventory_id]
      );

      const updateRes = await client.query(
        `UPDATE inventory_reservations
         SET crossmatch_status = 'released', updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [reservationId]
      );
      return updateRes.rows[0];
    });

    return res.status(200).json({
      reservation: released,
      message: 'Reservation released back to available stock.',
    });
  } catch (err) {
    return next(err);
  }
}

async function fulfillRequest(req, res, next) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    if (!requestId) {
      throw AppError.badRequest('Invalid request ID.');
    }

    const unitsToProvide = parsePositiveInt(req.body?.units_provided);
    if (!unitsToProvide) {
      throw AppError.badRequest('Must provide a valid positive integer number of units.');
    }

    const { updatedRequest, bloodGroup, unitsRequired, newFulfilled, newReqStatus, bloodBankId } =
      await withTransaction(async (client) => {
        const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [
          req.user.id,
        ]);
        if (bankRes.rows.length === 0) {
          throw AppError.forbidden('Blood bank profile not found.');
        }
        const callerBankId = bankRes.rows[0].id;

        const reqRes = await client.query(
          'SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE',
          [requestId]
        );
        if (reqRes.rows.length === 0) {
          throw AppError.notFound('Request not found.');
        }

        const bloodReq = reqRes.rows[0];
        if (bloodReq.status === 'fulfilled' || bloodReq.status === 'cancelled') {
          throw AppError.conflict(`Request is already ${bloodReq.status}.`);
        }

        if (bloodReq.required_by && new Date(bloodReq.required_by).getTime() < Date.now()) {
          throw AppError.conflict('Request deadline has passed');
        }

        const currentFulfilled = Number(bloodReq.units_fulfilled);
        const totalRequired = Number(bloodReq.units_required);
        if (currentFulfilled + unitsToProvide > totalRequired) {
          throw AppError.badRequest('Cannot over-fulfill a request.');
        }

        const componentType = bloodReq.component_type || 'Whole Blood';

        // 1. Lock caller bank's compatible reservations FIRST
        const reservedRes = await client.query(
          `SELECT ir.id AS reservation_id, ir.inventory_id, ir.units_reserved,
                  i.units_available AS inv_available, i.units_reserved AS inv_reserved
           FROM inventory_reservations ir
           JOIN inventory i ON ir.inventory_id = i.id
           WHERE ir.request_id = $1
             AND ir.blood_bank_id = $2
             AND ir.crossmatch_status = 'compatible'
             AND ir.expires_at > NOW()
             AND i.expiry_date > CURRENT_DATE
           ORDER BY i.expiry_date ASC, ir.created_at ASC
           FOR UPDATE`,
          [requestId, callerBankId]
        );

        // 2. Lock caller bank's FIFO available cleared non-expired inventory
        const invRes = await client.query(
          `SELECT id, units_available, units_reserved
           FROM inventory
           WHERE blood_bank_id = $1
             AND blood_type = $2
             AND component_type = $3
             AND status = 'available'
             AND tti_status = 'cleared'
             AND units_available > 0
             AND expiry_date > CURRENT_DATE
           ORDER BY expiry_date ASC, collection_date ASC
           FOR UPDATE`,
          [callerBankId, bloodReq.blood_group, componentType]
        );

        const totalReservedForReq = reservedRes.rows.reduce(
          (sum, row) => sum + parseFloat(row.units_reserved || 0),
          0
        );
        const totalAvailable = invRes.rows.reduce(
          (sum, row) => sum + parseFloat(row.units_available || 0),
          0
        );

        if (totalReservedForReq + totalAvailable < unitsToProvide) {
          throw AppError.badRequest(
            `Not enough inventory. Available ${bloodReq.blood_group} (${componentType}): ${totalReservedForReq + totalAvailable}`
          );
        }

        let remainingToFulfill = unitsToProvide;
        const consumedReservedByInv = new Map();

        // Consume compatible reservations first
        for (const resRow of reservedRes.rows) {
          if (remainingToFulfill <= 0) break;

          const resUnits = parseFloat(resRow.units_reserved);
          const unitsTaken = Math.min(resUnits, remainingToFulfill);
          const prevConsumed = consumedReservedByInv.get(resRow.inventory_id) || 0;
          consumedReservedByInv.set(resRow.inventory_id, prevConsumed + unitsTaken);

          if (unitsTaken >= resUnits) {
            await client.query(
              `UPDATE inventory_reservations
               SET crossmatch_status = 'fulfilled', updated_at = NOW()
               WHERE id = $1`,
              [resRow.reservation_id]
            );
          } else {
            await client.query(
              `UPDATE inventory_reservations
               SET units_reserved = units_reserved - $1, updated_at = NOW()
               WHERE id = $2`,
              [unitsTaken, resRow.reservation_id]
            );
          }

          const newInvReserved = Math.max(
            0,
            parseFloat(resRow.inv_reserved || 0) - (prevConsumed + unitsTaken)
          );
          const invAvailable = parseFloat(resRow.inv_available || 0);
          const nextInvStatus =
            invAvailable === 0 && newInvReserved === 0
              ? 'dispatched'
              : invAvailable === 0
              ? 'reserved'
              : 'available';

          await client.query(
            `UPDATE inventory
             SET units_reserved = GREATEST(0, units_reserved - $1),
                 status = $2::inventory_status,
                 updated_at = NOW()
             WHERE id = $3`,
            [unitsTaken, nextInvStatus, resRow.inventory_id]
          );

          await client.query(
            `INSERT INTO dispatch_logs (request_id, blood_bank_id, inventory_id, units_dispatched, dispatched_by)
             VALUES ($1, $2, $3, $4, $5)`,
            [requestId, callerBankId, resRow.inventory_id, unitsTaken, req.user.id]
          );

          remainingToFulfill -= unitsTaken;
        }

        // Consume FIFO available inventory next
        for (const row of invRes.rows) {
          if (remainingToFulfill <= 0) break;

          const availableInRow = parseFloat(row.units_available);
          const unitsTaken = Math.min(availableInRow, remainingToFulfill);
          const newAvailable = availableInRow - unitsTaken;
          const consumedRes = consumedReservedByInv.get(row.id) || 0;
          const effectiveReserved = Math.max(0, parseFloat(row.units_reserved || 0) - consumedRes);
          const newInvStatus =
            newAvailable === 0 && effectiveReserved === 0
              ? 'dispatched'
              : newAvailable === 0 && effectiveReserved > 0
              ? 'reserved'
              : 'available';

          await client.query(
            'UPDATE inventory SET units_available = $1, status = $2, updated_at = NOW() WHERE id = $3',
            [newAvailable, newInvStatus, row.id]
          );

          await client.query(
            `INSERT INTO dispatch_logs (request_id, blood_bank_id, inventory_id, units_dispatched, dispatched_by)
             VALUES ($1, $2, $3, $4, $5)`,
            [requestId, callerBankId, row.id, unitsTaken, req.user.id]
          );

          remainingToFulfill -= unitsTaken;
        }

        const nextFulfilled = currentFulfilled + unitsToProvide;
        const nextStatus = nextFulfilled >= totalRequired ? 'fulfilled' : 'partially_fulfilled';

        const updatedRes = await client.query(
          `UPDATE blood_requests
           SET units_fulfilled = $1, status = $2, updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [nextFulfilled, nextStatus, requestId]
        );

        return {
          updatedRequest: updatedRes.rows[0],
          bloodGroup: bloodReq.blood_group,
          unitsRequired: totalRequired,
          newFulfilled: nextFulfilled,
          newReqStatus: nextStatus,
          bloodBankId: callerBankId,
        };
      });

    // Notify hospital & check low stock AFTER transaction commits and outside rollback scope
    try {
      const hospitalUserRes = await pool.query(
        'SELECT u.id FROM users u JOIN hospitals h ON h.user_id = u.id WHERE h.id = $1',
        [updatedRequest.hospital_id]
      );
      if (hospitalUserRes.rows.length > 0) {
        const isFull = newReqStatus === 'fulfilled';
        await createNotification({
          user_id: hospitalUserRes.rows[0].id,
          type: isFull ? 'request_fulfilled' : 'request_partially_fulfilled',
          title: isFull ? 'Blood Request Fulfilled' : 'Partial Blood Supply Dispatched',
          message: isFull
            ? `Your request for ${unitsRequired} unit(s) of ${bloodGroup} has been fully fulfilled.`
            : `${unitsToProvide} unit(s) of ${bloodGroup} dispatched. ${unitsRequired - newFulfilled} unit(s) still pending.`,
          meta: {
            request_id: requestId,
            blood_group: bloodGroup,
            units_provided: unitsToProvide,
            status: newReqStatus,
          },
        });
      }
    } catch (notifyErr) {
      console.warn('[requests] Post-commit notification error:', notifyErr.message);
    }

    await checkAndNotifyLowStock(bloodBankId, bloodGroup);

    return res.status(200).json({
      request: updatedRequest,
      dispatched_units: unitsToProvide,
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelRequest(req, res, next) {
  try {
    const requestId = parsePositiveInt(req.params.id);
    if (!requestId) {
      throw AppError.badRequest('Invalid request ID.');
    }

    const cancelledRequest = await withTransaction(async (client) => {
      const hospRes = await client.query('SELECT id FROM hospitals WHERE user_id = $1', [
        req.user.id,
      ]);
      if (hospRes.rows.length === 0) {
        throw AppError.forbidden('Hospital profile not found.');
      }
      const hospitalId = hospRes.rows[0].id;

      const reqRes = await client.query(
        'SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE',
        [requestId]
      );
      if (reqRes.rows.length === 0) {
        throw AppError.notFound('Request not found.');
      }

      const bloodReq = reqRes.rows[0];
      if (bloodReq.hospital_id !== hospitalId) {
        throw AppError.forbidden('Forbidden. You can only cancel your own hospital requests.');
      }

      if (bloodReq.status !== 'pending' && bloodReq.status !== 'partially_fulfilled') {
        throw AppError.conflict(`Cannot cancel request with status '${bloodReq.status}'.`);
      }

      // Release all active compatible reservations back to available inventory
      const activeReservations = await client.query(
        `SELECT id, inventory_id, units_reserved
         FROM inventory_reservations
         WHERE request_id = $1 AND crossmatch_status = 'compatible'
         FOR UPDATE`,
        [requestId]
      );

      for (const resRow of activeReservations.rows) {
        const unitsToRelease = parseFloat(resRow.units_reserved);
        await client.query(
          `UPDATE inventory
           SET units_available = units_available + $1,
               units_reserved = GREATEST(0, units_reserved - $1),
               status = CASE
                 WHEN status IN ('discarded', 'expired') THEN status
                 WHEN expiry_date <= CURRENT_DATE THEN 'expired'::inventory_status
                 ELSE 'available'::inventory_status
               END,
               updated_at = NOW()
           WHERE id = $2`,
          [unitsToRelease, resRow.inventory_id]
        );
        await client.query(
          `UPDATE inventory_reservations
           SET crossmatch_status = 'released', updated_at = NOW()
           WHERE id = $1`,
          [resRow.id]
        );
      }

      const updated = await client.query(
        `UPDATE blood_requests
         SET status = 'cancelled', updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [requestId]
      );
      return updated.rows[0];
    });

    return res.status(200).json({
      request: cancelledRequest,
      message: 'Request cancelled.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createRequest,
  getHospitalRequests,
  getAllRequests,
  getRequestById,
  getRequestDispatches,
  reserveForRequest,
  releaseReservation,
  fulfillRequest,
  cancelRequest,
};
