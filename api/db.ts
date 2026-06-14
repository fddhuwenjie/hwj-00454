import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'timetracker.db');

const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      hourly_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
      email TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      client TEXT NOT NULL,
      budget_hours DECIMAL(10,2) NOT NULL,
      hourly_rate DECIMAL(10,2) NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      assigned_to INTEGER NOT NULL,
      estimated_hours DECIMAL(10,2) NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'todo',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (assigned_to) REFERENCES members(id)
    );

    CREATE TABLE IF NOT EXISTS time_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      task_id INTEGER NOT NULL,
      member_id INTEGER NOT NULL,
      start_time DATETIME,
      end_time DATETIME,
      duration_hours DECIMAL(10,2) NOT NULL DEFAULT 0,
      description TEXT,
      entry_date DATE NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'pending',
      is_locked INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES projects(id),
      FOREIGN KEY (task_id) REFERENCES tasks(id),
      FOREIGN KEY (member_id) REFERENCES members(id)
    );

    CREATE TABLE IF NOT EXISTS approval_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      time_entry_id INTEGER NOT NULL,
      approved_by INTEGER NOT NULL,
      action TEXT NOT NULL,
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (time_entry_id) REFERENCES time_entries(id),
      FOREIGN KEY (approved_by) REFERENCES members(id)
    );

    CREATE TABLE IF NOT EXISTS month_locks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL UNIQUE,
      locked_by INTEGER NOT NULL,
      locked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (locked_by) REFERENCES members(id)
    );
  `);

  seedData();
}

function seedData() {
  const memberCount = db.prepare('SELECT COUNT(*) as count FROM members').get() as { count: number };
  if (memberCount.count > 0) return;

  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - today.getDay() + 1);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);

  const fmt = (d: Date) => d.toISOString().split('T')[0];
  const fmtDt = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);

  const insertMember = db.prepare(
    'INSERT INTO members (name, role, hourly_rate, email) VALUES (?, ?, ?, ?)'
  );
  insertMember.run('张明', 'manager', 200, 'zhangming@team.com');
  insertMember.run('李芳', 'member', 150, 'lifang@team.com');
  insertMember.run('王强', 'member', 180, 'wangqiang@team.com');

  const startDate = new Date(today);
  startDate.setMonth(startDate.getMonth() - 1);
  const endDate = new Date(today);
  endDate.setMonth(endDate.getMonth() + 2);

  const insertProject = db.prepare(
    'INSERT INTO projects (name, client, budget_hours, hourly_rate, start_date, end_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertProject.run('智慧城市平台', '市政局', 500, 170, fmt(startDate), fmt(endDate), 'active');
  insertProject.run('电商后台系统', '远航科技', 300, 160, fmt(startDate), fmt(new Date(today.getFullYear(), today.getMonth() + 1, 15)), 'active');

  const insertTask = db.prepare(
    'INSERT INTO tasks (project_id, name, description, assigned_to, estimated_hours, status) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertTask.run(1, '用户认证模块', '实现OAuth2.0认证和JWT令牌管理', 1, 80, 'in_progress');
  insertTask.run(1, '数据可视化大屏', '实时展示城市IoT传感器数据', 2, 120, 'todo');
  insertTask.run(1, 'API网关开发', '微服务网关路由与限流', 3, 60, 'in_progress');
  insertTask.run(2, '商品管理后台', '商品CRUD与批量导入', 1, 40, 'in_progress');
  insertTask.run(2, '订单处理引擎', '订单状态机与支付回调', 2, 80, 'todo');
  insertTask.run(2, '库存预警系统', '低库存自动预警与补货建议', 3, 50, 'todo');

  const insertEntry = db.prepare(
    'INSERT INTO time_entries (project_id, task_id, member_id, start_time, end_time, duration_hours, description, entry_date, approval_status, is_locked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const entries: (string | number)[][] = [];

  for (let d = 0; d < 5; d++) {
    const day = new Date(monday);
    day.setDate(monday.getDate() + d);

    entries.push([1, 1, 1, fmtDt(new Date(day.setHours(9, 0))), fmtDt(new Date(day.setHours(12, 30))), 3.5, '开发认证接口', fmt(new Date(monday.getDate() + d < 10 ? monday : day)), 'approved', 0]);
    entries.push([1, 3, 3, fmtDt(new Date(day.setHours(9, 0))), fmtDt(new Date(day.setHours(11, 0))), 2, '编写网关路由规则', fmt(new Date(monday.getDate() + d < 10 ? monday : day)), 'approved', 0]);
    entries.push([2, 4, 1, fmtDt(new Date(day.setHours(14, 0))), fmtDt(new Date(day.setHours(17, 0))), 3, '商品列表开发', fmt(new Date(monday.getDate() + d < 10 ? monday : day)), d < 3 ? 'approved' : 'pending', 0]);
    entries.push([1, 2, 2, fmtDt(new Date(day.setHours(9, 30))), fmtDt(new Date(day.setHours(12, 0))), 2.5, '大屏数据对接', fmt(new Date(monday.getDate() + d < 10 ? monday : day)), d < 3 ? 'approved' : 'pending', 0]);
  }

  for (const e of entries) {
    insertEntry.run(...e as [string | number, ...((string | number)[])]);
  }
}

export default db;
