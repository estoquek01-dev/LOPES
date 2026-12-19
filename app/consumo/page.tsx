import './consumo.css';
import { ConsumoApp } from '@/ui/consumo/ConsumoApp';

export const metadata = { title: 'K3 · Consumo de Peças' };

export default function Consumo() {
  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      <ConsumoApp />
    </>
  );
}
