import '../consumo/consumo.css';
import { LoginForm } from '@/ui/LoginForm';

export const metadata = { title: 'K3 · Consumo de Peças' };

export default function Login() {
  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      <LoginForm tema="consumo" />
    </>
  );
}
