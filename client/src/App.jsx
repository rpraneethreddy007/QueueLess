// Main React component.
// This temporary screen verifies that Tailwind CSS is working.

function App() {
  return (
    <main className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <section className="text-center">
        <h1 className="text-5xl font-bold text-white">QueueLess</h1>

        <p className="mt-4 text-lg text-slate-400">
          Your queue, without the wait.
        </p>

        <div className="mt-8 inline-block rounded-lg bg-blue-600 px-6 py-3 text-white font-semibold">
          Tailwind is working!
        </div>
      </section>
    </main>
  );
}

export default App;
