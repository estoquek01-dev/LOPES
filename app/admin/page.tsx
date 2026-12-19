import '../consumo/consumo.css';
import { AdminApp } from '@/ui/admin/AdminApp';

export const metadata = { title: 'K3 · Administração' };

export default function Admin() {
  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      <AdminApp />
    </>
  );
}
