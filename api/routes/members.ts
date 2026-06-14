import express from 'express';
import db from '../db.js';

const router = express.Router();

router.get('/', (req, res) => {
  const members = db.prepare(`
    SELECT m.*, 
      (SELECT COALESCE(SUM(duration_hours), 0) FROM time_entries WHERE member_id = m.id) as total_hours
    FROM members m
    ORDER BY m.id
  `).all();
  res.json({ success: true, data: members });
});

router.put('/:id', (req, res) => {
  const { name, role, hourly_rate, email } = req.body;
  const info = db.prepare(`
    UPDATE members SET name = ?, role = ?, hourly_rate = ?, email = ? WHERE id = ?
  `).run(name, role, hourly_rate, email, req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: '成员不存在' });
  }
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
  res.json({ success: true, data: member });
});

export default router;
