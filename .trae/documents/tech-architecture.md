## 1. 架构设计

```mermaid
graph TB
    subgraph "前端 (React + Vite :3454)"
        A["React Router"] --> B["仪表盘"]
        A --> C["项目管理"]
        A --> D["工时记录"]
        A --> E["成本计算"]
        A --> F["报表中心"]
        A --> G["导出与审批"]
    end

    subgraph "后端 (Express :8454)"
        H["Express Router"] --> I["项目控制器"]
        H --> J["任务控制器"]
        H --> K["工时控制器"]
        H --> L["报表控制器"]
        H --> M["审批控制器"]
    end

    subgraph "数据层"
        N["SQLite 数据库"]
    end

    B --> H
    C --> H
    D --> H
    E --> H
    F --> H
    G --> H
    I --> N
    J --> N
    K --> N
    L --> N
    M --> N
```

## 2. 技术说明

- **前端**：React@18 + TypeScript + Tailwind CSS@3 + Vite
- **初始化工具**：vite-init (react-express-ts 模板)
- **后端**：Express@4 + TypeScript (ESM)
- **数据库**：SQLite3 (better-sqlite3)
- **状态管理**：Zustand
- **图表库**：Recharts
- **图标库**：lucide-react
- **前端端口**：3454
- **后端端口**：8454

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 仪表盘首页 |
| `/projects` | 项目列表 |
| `/projects/:id` | 项目详情(含任务) |
| `/time-tracking` | 工时记录(计时器+补录+记录列表) |
| `/costs` | 成本计算(多维度汇总) |
| `/reports` | 报表中心(周报/月报/利用率) |
| `/approvals` | 导出与审批 |

## 4. API定义

### 4.1 项目管理

```
GET    /api/projects              - 获取项目列表
POST   /api/projects              - 创建项目
GET    /api/projects/:id          - 获取项目详情
PUT    /api/projects/:id          - 更新项目
DELETE /api/projects/:id          - 删除项目

POST   /api/projects/:id/tasks    - 创建任务
PUT    /api/tasks/:id             - 更新任务
DELETE /api/tasks/:id             - 删除任务
PATCH  /api/tasks/:id/status      - 更新任务状态
```

### 4.2 工时记录

```
POST   /api/time-entries/start    - 开始计时 {projectId, taskId, memberId}
POST   /api/time-entries/:id/stop - 停止计时
POST   /api/time-entries/manual   - 手动补录 {projectId, taskId, memberId, date, duration, description}
GET    /api/time-entries          - 查询记录 ?memberId=&projectId=&date=
PUT    /api/time-entries/:id      - 编辑记录
DELETE /api/time-entries/:id      - 删除记录
GET    /api/time-entries/timer    - 获取当前进行中的计时
```

### 4.3 成本计算

```
GET    /api/costs/project/:id     - 项目成本详情
GET    /api/costs/by-member       - 按人员汇总
GET    /api/costs/by-task         - 按任务汇总
GET    /api/costs/by-date         - 按日期汇总
```

### 4.4 报表

```
GET    /api/reports/weekly        - 周报 ?weekStart=
GET    /api/reports/monthly       - 月报 ?month=
GET    /api/reports/utilization   - 利用率报告 ?month=
GET    /api/reports/weekly-csv    - 导出周报CSV
```

### 4.5 仪表盘

```
GET    /api/dashboard/stats       - 统计概览(本周/本月/今日工时)
GET    /api/dashboard/project-dist - 本周项目时间分布
GET    /api/dashboard/daily-hours  - 个人本周每日工时
GET    /api/dashboard/utilization  - 团队利用率排行
GET    /api/dashboard/budget-alert - 超预算项目列表
```

### 4.6 审批与锁定

```
GET    /api/approvals             - 待审批列表
POST   /api/approvals/:id/approve - 批准
POST   /api/approvals/:id/reject  - 驳回
GET    /api/approvals/history     - 审批历史
POST   /api/locks                 - 锁定月份 {month}
GET    /api/locks                 - 获取锁定状态
```

### 4.7 团队成员

```
GET    /api/members               - 成员列表
PUT    /api/members/:id           - 更新成员(含时薪设置)
```

## 5. 服务端架构图

```mermaid
graph LR
    A["Router"] --> B["Controller"]
    B --> C["Service"]
    C --> D["Repository"]
    D --> E["SQLite"]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    Member {
        int id PK
        string name
        string role
        decimal hourly_rate
        string email
    }

    Project {
        int id PK
        string name
        string client
        decimal budget_hours
        decimal hourly_rate
        date start_date
        date end_date
        string status
    }

    Task {
        int id PK
        int project_id FK
        string name
        string description
        int assigned_to FK
        decimal estimated_hours
        string status
    }

    TimeEntry {
        int id PK
        int project_id FK
        int task_id FK
        int member_id FK
        datetime start_time
        datetime end_time
        decimal duration_hours
        string description
        date entry_date
        string approval_status
        boolean is_locked
    }

    ApprovalLog {
        int id PK
        int time_entry_id FK
        int approved_by FK
        string action
        string comment
        datetime created_at
    }

    MonthLock {
        int id PK
        string month
        int locked_by FK
        datetime locked_at
    }

    Project ||--o{ Task : "has"
    Member ||--o{ Task : "assigned"
    Project ||--o{ TimeEntry : "has"
    Task ||--o{ TimeEntry : "has"
    Member ||--o{ TimeEntry : "records"
    TimeEntry ||--o{ ApprovalLog : "has"
    Member ||--o{ ApprovalLog : "approves"
    Member ||--o{ MonthLock : "locks"
```

### 6.2 数据定义语言

```sql
CREATE TABLE members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    hourly_rate DECIMAL(10,2) NOT NULL DEFAULT 0,
    email TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE projects (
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

CREATE TABLE tasks (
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

CREATE TABLE time_entries (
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

CREATE TABLE approval_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    time_entry_id INTEGER NOT NULL,
    approved_by INTEGER NOT NULL,
    action TEXT NOT NULL,
    comment TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (time_entry_id) REFERENCES time_entries(id),
    FOREIGN KEY (approved_by) REFERENCES members(id)
);

CREATE TABLE month_locks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL UNIQUE,
    locked_by INTEGER NOT NULL,
    locked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (locked_by) REFERENCES members(id)
);
```
