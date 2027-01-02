import Link from 'next/link'
import { Logo, LogoMark } from '@/components/Logo'

const FEATURES = [
  {
    color: '#a78bfa',
    title: 'Visual project canvas',
    text: 'One center node for your main branch. Four corner nodes for your modules. Lines show each module status at a glance.'
  },
  {
    color: '#34d399',
    title: 'Live presence',
    text: 'See who is online, idle or working, and which module they are on, in real time.'
  },
  {
    color: '#22d3ee',
    title: 'In-app code workspace',
    text: 'Write code in Monaco Editor, the editor from VS Code. Submitting opens a real branch and pull request on GitHub.'
  },
  {
    color: '#fbbf24',
    title: 'AI code agent',
    text: 'Every submission gets an inspection report for syntax errors, broken imports, type errors and merge conflicts.'
  },
  {
    color: '#f87171',
    title: 'Review queue and one-click merge',
    text: 'The team lead reads the diff and the AI report, then approves or requests changes. Approved work merges to main.'
  },
  {
    color: '#64748b',
    title: 'Activity feed',
    text: 'Logins, submissions, approvals, merges and feedback stay in one live timeline for the whole team.'
  }
]

const ORBIT_NODES = [
  { module: 'Database', user: 'you', color: '#22d3ee', status: 'Working', dot: '#34d399', position: 'left-[15%] top-[15%]' },
  { module: 'UI/UX', user: 'maya', color: '#a78bfa', status: 'In review', dot: '#fbbf24', position: 'left-[85%] top-[15%]' },
  { module: 'API', user: 'arjun', color: '#fbbf24', status: 'Idle', dot: '#64748b', position: 'left-[15%] top-[85%]' },
  { module: 'Prototype', user: 'leo', color: '#34d399', status: 'Conflict', dot: '#f87171', position: 'left-[85%] top-[85%]' }
]

const ORBIT_LINES = [
  { x2: 15, y2: 15, stroke: '#34d399', dashed: false },
  { x2: 85, y2: 15, stroke: '#fbbf24', dashed: true },
  { x2: 15, y2: 85, stroke: '#64748b', dashed: false },
  { x2: 85, y2: 85, stroke: '#f87171', dashed: false }
]

function OrbitShowcase() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px] select-none">
      <div
        aria-hidden="true"
        className="absolute inset-8 rounded-full border border-white/[0.05]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-20 rounded-full border border-dashed border-white/[0.06]"
      />
      <svg viewBox="0 0 100 100" fill="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {ORBIT_LINES.map((line, index) => (
          <line
            key={index}
            x1="50"
            y1="50"
            x2={line.x2}
            y2={line.y2}
            stroke={line.stroke}
            strokeWidth="0.7"
            strokeOpacity="0.85"
            strokeDasharray={line.dashed ? '2.5 2' : undefined}
            className={line.dashed ? 'animate-dash-flow' : undefined}
          />
        ))}
      </svg>

      {/* Center hub */}
      <div className="absolute left-1/2 top-1/2 flex h-36 w-36 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-accent/40 bg-ink-900 shadow-glow sm:h-44 sm:w-44">
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-accent-soft">
          Main
        </span>
        <span className="mt-1 font-mono text-xs text-slate-300 sm:text-sm">codeorbit/main</span>
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-status-green/25 bg-status-green/10 px-2 py-0.5 text-[10px] font-medium text-status-green">
          <span className="h-1.5 w-1.5 rounded-full bg-status-green" />
          Healthy
        </span>
      </div>

      {/* Module nodes */}
      {ORBIT_NODES.map((node) => (
        <div
          key={node.module}
          className={`absolute ${node.position} w-[104px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-ink-850/95 p-2.5 shadow-card backdrop-blur sm:w-[124px] sm:p-3`}
        >
          <div className="flex items-center justify-between">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold text-ink-950 sm:h-7 sm:w-7 sm:text-xs"
              style={{ backgroundColor: node.color }}
            >
              {node.module[0]}
            </span>
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: node.dot, boxShadow: `0 0 10px ${node.dot}` }}
            />
          </div>
          <p className="mt-2 text-[11px] font-semibold text-white sm:text-xs">{node.module}</p>
          <p className="font-mono text-[10px] text-slate-500">@{node.user}</p>
          <p className="mt-1 truncate text-[10px] text-slate-400">{node.status}</p>
        </div>
      ))}
    </div>
  )
}

export default function LandingPage() {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid opacity-70 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 h-[520px] w-[860px] -translate-x-1/2 rounded-full bg-accent/20 blur-[150px]"
      />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn-primary !px-4 !py-2.5">
            Sign in
          </Link>
        </nav>
      </header>

      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-8 lg:grid-cols-[1.02fr_1fr] lg:pb-24 lg:pt-14">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-medium text-slate-300">
            <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent-bright" />
            Real-time Git collaboration for teams of up to 7
          </span>

          <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Your codebase,
            <br />
            <span className="text-gradient">in orbit.</span>
          </h1>

          <p className="mt-6 max-w-lg text-base leading-relaxed text-slate-400 sm:text-lg">
            CodeOrbit puts your main branch at the center of a live canvas. Each teammate owns a
            module node, submits work for review, and an AI agent checks the code before the team
            lead merges it.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/login" className="btn-primary !px-6 !py-3.5 text-[15px]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.9 10.9 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              Continue with GitHub
            </Link>
            <a href="#how-it-works" className="btn-ghost !px-5 !py-3.5 text-[15px]">
              See how it works
            </a>
          </div>

          <dl className="mt-10 grid max-w-md grid-cols-3 gap-4">
            {[
              ['4', 'module nodes'],
              ['1', 'live canvas'],
              ['0', 'merge surprises']
            ].map(([value, label]) => (
              <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
                <dt className="sr-only">{label}</dt>
                <dd className="text-2xl font-semibold text-white">{value}</dd>
                <dd className="text-xs text-slate-500">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative animate-fade-up [animation-delay:120ms]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[2rem] bg-accent/10 blur-3xl" />
          <div className="relative rounded-[2rem] border border-white/[0.07] bg-ink-900/60 p-4 shadow-card backdrop-blur sm:p-6">
            <div className="mb-2 flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
              </div>
              <span className="font-mono text-[11px] text-slate-500">team: myapp-orbital</span>
            </div>
            <OrbitShowcase />
          </div>
        </div>
      </section>

      <section id="how-it-works" className="relative z-10 mx-auto max-w-6xl px-6 pb-24">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            One canvas. The whole workflow.
          </h2>
          <p className="mt-3 text-slate-400">
            CodeOrbit is a visual layer on top of GitHub. No custom git system, no command line, no
            lost work.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <article
              key={feature.title}
              className="group rounded-2xl border border-white/[0.07] bg-ink-900/70 p-5 shadow-card transition hover:-translate-y-0.5 hover:border-white/[0.14]"
            >
              <span
                aria-hidden="true"
                className="block h-2 w-2 rounded-full"
                style={{ backgroundColor: feature.color, boxShadow: `0 0 14px ${feature.color}` }}
              />
              <h3 className="mt-4 text-[15px] font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.text}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-xs text-slate-500 sm:flex-row">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="h-4 w-4" />
            CodeOrbit
          </span>
          <span>Built for student teams and small startup teams.</span>
        </div>
      </footer>
    </main>
  )
}
