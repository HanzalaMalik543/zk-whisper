export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
      <main className="flex flex-col items-center gap-8 px-8 py-16">
        <h1 className="text-4xl font-bold text-zinc-900 dark:text-zinc-50">
          ZK-Whisper
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">
          Zero-knowledge whistleblowing platform
        </p>
      </main>
    </div>
  );
}
