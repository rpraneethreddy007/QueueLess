import { Link } from "react-router-dom";
import OrganizationDirectory from "../components/OrganizationDirectory.jsx";

const steps = [
  {
    number: "01",
    title: "Discover",
    description:
      "Find approved organizations and explore the services they offer.",
  },
  {
    number: "02",
    title: "Join",
    description:
      "Choose a service and join its queue without standing in a physical line.",
  },
  {
    number: "03",
    title: "Track",
    description:
      "Keep track of your queue progress and know when your turn is approaching.",
  },
];

export default function HomePage() {
  return (
    <main>
      {/* Hero section */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div
          aria-hidden="true"
          className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 md:grid-cols-2 lg:py-28">
          <div>
            <span className="inline-flex rounded-full border border-blue-400/30 bg-blue-400/10 px-4 py-2 text-sm font-medium text-blue-300">
              Virtual queues, made simple
            </span>

            <h1 className="mt-7 max-w-xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Spend less time waiting.
              <span className="mt-2 block text-blue-400">
                Make more of your day.
              </span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-7 text-slate-300 sm:text-lg">
              Discover organizations, explore their services, and join queues
              without spending your time standing in line.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                to="/login"
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-slate-950"
              >
                Get started
              </Link>

              <a
                href="#how-it-works"
                className="rounded-lg border border-slate-600 px-6 py-3 font-semibold text-white transition hover:border-slate-400 hover:bg-white/5 focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                How it works
              </a>
            </div>

            <p className="mt-6 text-sm text-slate-400">
              Discover approved organizations without an account.
            </p>
          </div>

          {/* Visual representation of the QueueLess workflow */}
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-400">Introducing</p>
                <h2 className="mt-1 text-2xl font-bold">QueueLess</h2>
              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-2xl">
                Q
              </div>
            </div>

            <div className="mt-8 space-y-4">
              {steps.map((step) => (
                <div
                  key={step.number}
                  className="flex gap-4 rounded-2xl border border-white/10 bg-slate-900/70 p-4"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-sm font-bold text-blue-400">
                    {step.number}
                  </span>

                  <div>
                    <h3 className="font-semibold text-white">{step.title}</h3>

                    <p className="mt-1 text-sm leading-6 text-slate-400">
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Public organization discovery */}
      <OrganizationDirectory />

      {/* How it works */}
      <section
        id="how-it-works"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24"
      >
        <div className="max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
            Simple process
          </p>

          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            A better way to manage your waiting time.
          </h2>

          <p className="mt-4 leading-7 text-slate-600">
            QueueLess connects customers with organizations through a simple
            virtual queue experience.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {steps.map((step) => (
            <article
              key={step.number}
              className="rounded-2xl border border-slate-200 bg-white p-7 transition hover:-translate-y-1 hover:shadow-lg"
            >
              <p className="text-sm font-bold text-blue-600">
                STEP {step.number}
              </p>

              <h3 className="mt-5 text-xl font-bold text-slate-900">
                {step.title}
              </h3>

              <p className="mt-3 leading-7 text-slate-600">
                {step.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Final call to action */}
      <section className="bg-blue-50 px-5 py-16 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Ready to get started?
            </h2>

            <p className="mt-2 text-slate-600">
              Sign in to continue to your QueueLess account.
            </p>
          </div>

          <Link
            to="/login"
            className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700"
          >
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
