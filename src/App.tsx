import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import Projects from "@/pages/Projects";
import TimeTracking from "@/pages/TimeTracking";
import LeaveOvertime from "@/pages/LeaveOvertime";
import Billing from "@/pages/Billing";
import Costs from "@/pages/Costs";
import Reports from "@/pages/Reports";
import Approvals from "@/pages/Approvals";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="time-tracking" element={<TimeTracking />} />
          <Route path="leave-overtime" element={<LeaveOvertime />} />
          <Route path="billing" element={<Billing />} />
          <Route path="costs" element={<Costs />} />
          <Route path="reports" element={<Reports />} />
          <Route path="approvals" element={<Approvals />} />
        </Route>
      </Routes>
    </Router>
  );
}
