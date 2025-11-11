export const metadata = { title: 'AI 특허명세서 생성기' };
import '../styles/globals.css';
export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}