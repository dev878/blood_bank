const pool = require('../../../../shared/db/pool');
const notify = require('../../../../shared/utils/notify');
const { parsePositiveInt, VALID_BLOOD_TYPES } = require('../../../../shared/utils/validators');

exports.createRequest = async (req, res, next) => {
  try {
    const { urgency, patient_name, patient_gender, diagnosis, required_by, notes } = req.body;
    const requests = req.body.requests; // Array of { blood_group, units_required }

    if (!Array.isArray(requests) || requests.length === 0) {
      return res.status(400).json({ error: 'Requests array is required' });
    }
    for (const reqData of requests) {
      if (!VALID_BLOOD_TYPES.includes(reqData?.blood_group)) {
        return res.status(400).json({ error: `Invalid blood_group: ${reqData?.blood_group}` });
      }
      const unitsRequired = parsePositiveInt(reqData?.units_required);
      if (!unitsRequired || unitsRequired > 50) {
        return res.status(400).json({ error: 'units_required must be an integer between 1 and 50' });
      }
    }

    const hospitalQuery = await pool.query('SELECT id FROM hospitals WHERE user_id = $1', [req.user.id]);
    if (hospitalQuery.rows.length === 0) {
      return res.status(403).json({ error: 'Hospital profile not found' });
    }
    const hospital_id = hospitalQuery.rows[0].id;

    // Start transaction for multiple blood groups
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const createdRequests = [];

      for (let reqData of requests) {
        const query = `
          INSERT INTO blood_requests 
          (hospital_id, blood_group, units_required, urgency, patient_name, patient_gender, diagnosis, required_by, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING *
        `;
        const values = [
          hospital_id, reqData.blood_group, reqData.units_required, urgency || 'routine',
          patient_name, patient_gender || null, diagnosis, required_by, notes
        ];
        const resObj = await client.query(query, values);
        createdRequests.push(resObj.rows[0]);
      }

      await client.query('COMMIT');
      res.status(201).json({ message: 'Requests created successfully', requests: createdRequests });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
};

exports.getHospitalRequests = async (req, res, next) => {
  try {
    const hospitalQuery = await pool.query('SELECT id FROM hospitals WHERE user_id = $1', [req.user.id]);
    if (hospitalQuery.rows.length === 0) return res.status(404).json({ error: 'Hospital profile not found' });

    const query = `SELECT * FROM blood_requests WHERE hospital_id = $1 ORDER BY created_at DESC`;
    const result = await pool.query(query, [hospitalQuery.rows[0].id]);
    res.status(200).json(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.getAllRequests = async (req, res, next) => {
  try {
    const query = `
      SELECT r.*, h.hospital_name, h.city, h.state, h.address 
      FROM blood_requests r
      JOIN hospitals h ON r.hospital_id = h.id
      ORDER BY 
        CASE r.urgency 
          WHEN 'critical' THEN 1 
          WHEN 'urgent' THEN 2 
          ELSE 3 
        END,
        r.created_at ASC
    `;
    const result = await pool.query(query);
    res.status(200).json(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.fulfillRequest = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const requestId = parsePositiveInt(req.params.id);
    const unitsToProvide = parsePositiveInt(req.body?.units_provided);

    if (!requestId) {
      return res.status(400).json({ error: 'Invalid request ID' });
    }
    if (!unitsToProvide) {
      return res.status(400).json({ error: 'Must provide a valid positive integer number of units' });
    }

    await client.query('BEGIN');

    // 1. Get the staff's blood bank id
    const bankRes = await client.query('SELECT id FROM blood_banks WHERE user_id = $1', [req.user.id]);
    if (bankRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Blood bank profile not found' });
    }
    const bloodBankId = bankRes.rows[0].id;

    // 2. Lock the request row
    const reqRes = await client.query('SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE', [requestId]);
    if (reqRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Request not found' });
    }

    const bloodReq = reqRes.rows[0];
    const { blood_group, units_fulfilled, units_required } = bloodReq;

    if (Number(units_fulfilled) + unitsToProvide > Number(units_required)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Cannot over-fulfill a request' });
    }

    // 3. Scan and lock available inventory units (FIFO approach)
    const invRes = await client.query(`
      SELECT id, units_available 
      FROM inventory 
      WHERE blood_bank_id = $1 AND blood_type = $2 AND status = 'available' 
      ORDER BY collection_date ASC 
      FOR UPDATE
    `, [bloodBankId, blood_group]);

    let totalAvailable = invRes.rows.reduce((sum, r) => sum + parseFloat(r.units_available), 0);
    if (totalAvailable < unitsToProvide) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Not enough inventory. Available ${blood_group}: ${totalAvailable}` });
    }

    // 4. Decrement inventory rows and create dispatch audits
    let remainingToFulfill = unitsToProvide;
    for (const row of invRes.rows) {
      if (remainingToFulfill <= 0) break;
      
      const availableInRow = parseFloat(row.units_available);
      const unitsTaken = Math.min(availableInRow, remainingToFulfill);
      const newAvailable = availableInRow - unitsTaken;

      let newStatus = 'available';
      if (newAvailable === 0) newStatus = 'dispatched';

      await client.query(
        'UPDATE inventory SET units_available = $1, status = $2, updated_at = NOW() WHERE id = $3',
        [newAvailable, newStatus, row.id]
      );

      // Audit trail table insert
      await client.query(
        'INSERT INTO dispatch_logs (request_id, blood_bank_id, inventory_id, units_dispatched, dispatched_by) VALUES ($1, $2, $3, $4, $5)',
        [requestId, bloodBankId, row.id, unitsTaken, req.user.id]
      );

      remainingToFulfill -= unitsTaken;
    }

    // 5. Update the blood_requests table status
    const newFulfilled = Number(units_fulfilled) + unitsToProvide;
    let newReqStatus = 'pending';
    if (newFulfilled >= units_required) {
      newReqStatus = 'fulfilled';
    } else if (newFulfilled > 0) {
      newReqStatus = 'partially_fulfilled';
    }

    const updateQuery = `
      UPDATE blood_requests 
      SET units_fulfilled = $1, status = $2, updated_at = NOW() 
      WHERE id = $3 
      RETURNING *
    `;
    const updated = await client.query(updateQuery, [newFulfilled, newReqStatus, requestId]);

    await client.query('COMMIT');

    const updatedRequest = updated.rows[0];

    // Notify the hospital user about their request status
    const hospitalUserRes = await pool.query(
      'SELECT u.id FROM users u JOIN hospitals h ON h.user_id = u.id WHERE h.id = $1',
      [updatedRequest.hospital_id]
    );
    if (hospitalUserRes.rows.length > 0) {
      const isFull = newReqStatus === 'fulfilled';
      notify({
        user_id: hospitalUserRes.rows[0].id,
        type: isFull ? 'request_fulfilled' : 'request_partially_fulfilled',
        title: isFull ? '✅ Blood Request Fulfilled' : '🩸 Partial Blood Supply Dispatched',
        message: isFull
          ? `Your request for ${units_required} unit(s) of ${blood_group} has been fully fulfilled.`
          : `${unitsToProvide} unit(s) of ${blood_group} dispatched. ${Number(units_required) - newFulfilled} unit(s) still pending.`,
        meta: { request_id: requestId, blood_group, units_provided: unitsToProvide, status: newReqStatus },
      });
    }

    res.status(200).json(updatedRequest);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};
