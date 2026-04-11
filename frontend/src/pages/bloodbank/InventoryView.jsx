import { useState, useEffect } from 'react';
import * as inventoryAPI from '../../api/inventory';

export default function InventoryView() {
  const [inventory, setInventory] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bloodFilter, setBloodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('available');

  useEffect(() => {
    fetchInventory();
  }, [bloodFilter, statusFilter]);

  const fetchInventory = async () => {
    try {
      const params = {};
      if (bloodFilter) params.blood_type = bloodFilter;
      if (statusFilter) params.status = statusFilter;

      const [inv, avail] = await Promise.all([
        inventoryAPI.getInventory(params),
        inventoryAPI.getAvailability(),
      ]);

      setInventory(inv.inventory || []);
      setAvailability(avail.availability || []);
    } catch (err) {
      console.error('Fetch inventory error:', err);
    } finally {
      setLoading(false);
    }
  };

  const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  const getDaysUntilExpiry = (expiryDate) => {
    const diff = new Date(expiryDate) - new Date();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const getExpiryBadge = (days) => {
    if (days <= 0) return 'badge-danger';
    if (days <= 7) return 'badge-warning';
    return 'badge-success';
  };

  return (
    <div>
      <div className="page-header">
        <h1>Inventory Management</h1>
        <p>FIFO-sorted blood inventory — oldest expiry first</p>
      </div>

      <div className="search-bar">
        <select className="form-select" value={bloodFilter} onChange={(e) => setBloodFilter(e.target.value)}>
          <option value="">All Blood Types</option>
          {bloodTypes.map((bt) => <option key={bt} value={bt}>{bt}</option>)}
        </select>
        <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="available">Available</option>
          <option value="reserved">Reserved</option>
          <option value="dispatched">Dispatched</option>
          <option value="expired">Expired</option>
          <option value="">All Statuses</option>
        </select>
      </div>

      {loading ? (
        <div className="loading-container"><div className="spinner"></div><span>Loading inventory...</span></div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Blood Type</th>
                <th>Available</th>
                <th>Reserved</th>
                <th>Collected</th>
                <th>Expires</th>
                <th>Days Left</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {inventory.length === 0 ? (
                <tr><td colSpan="8"><div className="empty-state"><p>No inventory items found</p></div></td></tr>
              ) : (
                inventory.map((item) => {
                  const daysLeft = getDaysUntilExpiry(item.expiry_date);
                  return (
                    <tr key={item.id}>
                      <td>#{item.id}</td>
                      <td><span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{item.blood_type}</span></td>
                      <td>{parseFloat(item.units_available).toFixed(0)}</td>
                      <td>{parseFloat(item.units_reserved).toFixed(0)}</td>
                      <td>{new Date(item.collection_date).toLocaleDateString()}</td>
                      <td>{new Date(item.expiry_date).toLocaleDateString()}</td>
                      <td><span className={`badge ${getExpiryBadge(daysLeft)}`}>{daysLeft <= 0 ? 'Expired' : `${daysLeft}d`}</span></td>
                      <td><span className={`badge ${item.status === 'available' ? 'badge-success' : item.status === 'expired' ? 'badge-danger' : 'badge-info'}`}>{item.status}</span></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
