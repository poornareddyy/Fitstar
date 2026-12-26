import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import { getImageProps } from 'next/image'
import './globals.css'
export const metadata = {
  title: 'FITSTAR · Fitness like a superstar',
  description: 'Your daily nutrition, fitness and transformation tracker.',
}
function imageUrl(src: string, width: number, height: number) {
  const { props } = getImageProps({ src, width, height, alt: '' })
  return 'url("' + props.src + '")'
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const assets = {
    '--photos': imageUrl('/meals.png', 240, 240),
    '--streak': imageUrl('/streak.png', 500, 200),
  } as React.CSSProperties
  return (
    <html lang="en-IN">
      <body style={assets}>{children}</body>
    </html>
  )
}
