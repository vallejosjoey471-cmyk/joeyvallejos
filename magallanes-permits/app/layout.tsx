import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Magallanes | Building Permit Portal', description: 'Online Building Permit Management System — Municipality of Magallanes, Agusan del Norte' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
