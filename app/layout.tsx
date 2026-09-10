import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: '고도리와 비도리 · 옥상에서', description: '기억 속 두 고양이와 함께 보내는 작은 옥상의 오후.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
