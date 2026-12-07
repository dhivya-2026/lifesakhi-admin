import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./pages/LoginPage";
import { AuthHandoffPage } from "./pages/AuthHandoffPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/handoff" element={<AuthHandoffPage />} />
        <Route path="/dashboard" element={<AdminDashboardPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
