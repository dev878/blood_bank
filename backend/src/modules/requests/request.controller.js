const { pool, withTransaction } = require('../../config/db');
const AppError = require('../../errors/AppError');
const {
  parsePositiveInt,
  parseValidDate,
  VALID_BLOOD_TYPES,
  VALID_URGENCY_LEVELS,
} = require('../../utils/validators');
const { createNotification, notifyBloodBanks } = require('../../services/notification.service');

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

    const aggregatedByGroup = new Map();
    for (const item of requests) {
      const bloodGroup = item?.blood_group;
      if (!VALID_BLOOD_TYPES.includes(bloodGroup)) {
        throw AppError.badRequest(`Invalid blood_group: ${bloodGroup}`);
      }
      const unitsRequired = parsePositiveInt(item?.units_required);
      if (!unitsRequired || unitsRequired > 50) {
        throw AppError.badRequest('units_required must be an integer between 1 and 50.');
      }

      const nextTotal = (aggregatedByGroup.get(bloodGroup) || 0) + unitsRequired;
      if (nextTotal > 50) {
        throw AppError.badRequest(
          `Total units_required for ${bloodGroup} exceeds maximum of 50 units per request.`
        );
      }
      aggregatedByGroup.set(bloodGroup, nextTotal);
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
      for (const [bloodGroup, totalUnits] of aggregatedByGroup.entries()) {
        const insertRes = await client.query(
          `INSERT INTO blood_requests (
             hospital_id, blood_group, units_required, urgency,
             patient_name, patient_gender, diagnosis, required_by, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING *`,
          [
            hospital.id,
            bloodGroup,
            totalUnits,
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

    if (urgency === 'urgent' || urgency === 'critical') {
      const summary = createdRequests
        .map((r) => `${r.units_required}u ${r.blood_group}`)
        .join(', ');
      await notifyBloodBanks({
        type: urgency === 'critical' ? 'critical_blood_request' : 'urgent_blood_request',
        title: `${urgency.toUpperCase()} Blood Request from ${hospital.hospital_name}`,
        message: `${hospital.hospital_name} urgently needs ${summary} for patient ${trimmedPatientName}.`,
        meta: {
          hospital_id: hospital.id,
          urgency,
          request_ids: createdRequests.map((r) => r.id),
        },
      });
    }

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

    return res.status(200).json({
      requests: result.rows,
      count: result.rows.length,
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

    return res.status(200).json({
      requests: result.rows,
      count: result.rows.length,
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

    const { updatedRequest, bloodGroup, unitsRequired, newFulfilled, newReqStatus } =
      await withTransaction(async (client) => {
        const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [
          req.user.id,
        ]);
        if (bankRes.rows.length === 0) {
          throw AppError.forbidden('Blood bank profile not found.');
        }
        const bloodBankId = bankRes.rows[0].id;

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

        const currentFulfilled = Number(bloodReq.units_fulfilled);
        const totalRequired = Number(bloodReq.units_required);
        if (currentFulfilled + unitsToProvide > totalRequired) {
          throw AppError.badRequest('Cannot over-fulfill a request.');
        }

        const invRes = await client.query(
          `SELECT id, units_available
           FROM inventory
           WHERE blood_bank_id = $1
             AND blood_type = $2
             AND status = 'available'
             AND units_available > 0
             AND expiry_date > CURRENT_DATE
           ORDER BY expiry_date ASC, collection_date ASC
           FOR UPDATE`,
          [bloodBankId, bloodReq.blood_group]
        );

        const totalAvailable = invRes.rows.reduce(
          (sum, row) => sum + parseFloat(row.units_available),
          0
        );
        if (totalAvailable < unitsToProvide) {
          throw AppError.badRequest(
            `Not enough inventory. Available ${bloodReq.blood_group}: ${totalAvailable}`
          );
        }

        let remainingToFulfill = unitsToProvide;
        for (const row of invRes.rows) {
          if (remainingToFulfill <= 0) break;

          const availableInRow = parseFloat(row.units_available);
          const unitsTaken = Math.min(availableInRow, remainingToFulfill);
          const newAvailable = availableInRow - unitsTaken;
          const newInvStatus = newAvailable === 0 ? 'dispatched' : 'available';

          await client.query(
            'UPDATE inventory SET units_available = $1, status = $2, updated_at = NOW() WHERE id = $3',
            [newAvailable, newInvStatus, row.id]
          );

          await client.query(
            `INSERT INTO dispatch_logs (request_id, blood_bank_id, inventory_id, units_dispatched, dispatched_by)
             VALUES ($1, $2, $3, $4, $5)`,
            [requestId, bloodBankId, row.id, unitsTaken, req.user.id]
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
        };
      });

    // Notify hospital AFTER transaction commits and outside rollback scope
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

      if (bloodReq.status !== 'pending') {
        throw AppError.conflict(`Cannot cancel request with status '${bloodReq.status}'.`);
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
  fulfillRequest,
  cancelRequest,
};
