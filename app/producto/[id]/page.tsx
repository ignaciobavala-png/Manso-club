import { notFound } from 'next/navigation';
import { getProducto } from './datos';
import { ProductoDetalle } from './ProductoDetalle';

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ProductoPage({ params }: Props) {
  const { id } = await params;
  const producto = await getProducto(id);
  if (!producto) notFound();
  return <ProductoDetalle producto={producto} />;
}
