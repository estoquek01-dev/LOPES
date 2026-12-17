import '../dashboard.css';
import { LoginForm } from '@/ui/LoginForm';

export const metadata = { title: 'K3 · Dashboard Comercial' };

export default function LoginDashboard() {
  return <LoginForm tema="dashboard" />;
}
