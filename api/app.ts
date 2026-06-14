/**
 * This is a API server
 */

import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express'
import cors from 'cors'
import path from 'path'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import authRoutes from './routes/auth.js'
import memberRoutes from './routes/members.js'
import projectRoutes from './routes/projects.js'
import taskRoutes from './routes/tasks.js'
import timeEntryRoutes from './routes/time-entries.js'
import costRoutes from './routes/costs.js'
import reportRoutes from './routes/reports.js'
import approvalRoutes from './routes/approvals.js'
import dashboardRoutes from './routes/dashboard.js'
import templateRoutes from './routes/templates.js'
import overtimeRoutes from './routes/overtime.js'
import leaveRoutes from './routes/leaves.js'
import billingRoutes from './routes/billing.js'
import { initDatabase } from './db.js'

initDatabase()

// for esm mode
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// load env
dotenv.config()

const app: express.Application = express()

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

/**
 * API Routes
 */
app.use('/api/auth', authRoutes)
app.use('/api/members', memberRoutes)
app.use('/api/projects', projectRoutes)
app.use('/api/tasks', taskRoutes)
app.use('/api/time-entries', timeEntryRoutes)
app.use('/api/costs', costRoutes)
app.use('/api/reports', reportRoutes)
app.use('/api/approvals', approvalRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/templates', templateRoutes)
app.use('/api/overtime', overtimeRoutes)
app.use('/api/leaves', leaveRoutes)
app.use('/api/billing', billingRoutes)

/**
 * health
 */
app.use(
  '/api/health',
  (req: Request, res: Response, next: NextFunction): void => {
    res.status(200).json({
      success: true,
      message: 'ok',
    })
  },
)

/**
 * error handler middleware
 */
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  res.status(500).json({
    success: false,
    error: 'Server internal error',
  })
})

/**
 * 404 handler
 */
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API not found',
  })
})

export default app
