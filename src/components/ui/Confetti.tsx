'use client'

import { useEffect, useRef } from 'react'

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  rotation: number
  spin: number
}

const COLORS = ['#34d399', '#8b5cf6', '#a78bfa', '#22d3ee', '#fbbf24', '#ffffff']
const FRAMES = 150

/**
 * Full-screen confetti burst. Increment `trigger` to fire a new burst.
 * Renders nothing visible until a burst is in flight.
 */
export function Confetti({ trigger }: { trigger: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (trigger <= 0) return
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
    }
    resize()
    window.addEventListener('resize', resize)

    const particles: Particle[] = Array.from({ length: 170 }, () => ({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * window.innerWidth * 0.35,
      y: window.innerHeight * 0.4 + (Math.random() - 0.5) * 90,
      vx: (Math.random() - 0.5) * 15,
      vy: -6 - Math.random() * 11,
      size: 5 + Math.random() * 7,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.32
    }))

    let frame = 0
    let raf = 0

    const draw = () => {
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      frame += 1

      for (const particle of particles) {
        particle.vy += 0.34
        particle.vx *= 0.994
        particle.x += particle.vx
        particle.y += particle.vy
        particle.rotation += particle.spin

        context.save()
        context.translate(particle.x, particle.y)
        context.rotate(particle.rotation)
        context.globalAlpha = Math.max(0, 1 - frame / FRAMES)
        context.fillStyle = particle.color
        context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.58)
        context.restore()
      }

      if (frame < FRAMES) {
        raf = window.requestAnimationFrame(draw)
      } else {
        context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      }
    }

    raf = window.requestAnimationFrame(draw)

    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [trigger])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[80] h-full w-full"
    />
  )
}
