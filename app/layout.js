import './globals.css';
export const metadata = {
  title: 'Walian Perfumes | Interactive POS Demo',
  description: 'Interactive multi-branch perfume POS demo',
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
