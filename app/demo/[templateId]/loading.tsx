export default function DemoTemplateLoading() {
  return (
    <div className="min-h-screen animate-pulse bg-[#FAF7F2]">
      <div className="h-12 w-full bg-[#0F172A]" />
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-12">
        <div className="mb-8 h-12 w-48 rounded-lg bg-black/10" />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div className="h-6 w-40 rounded bg-black/10" />
            <div className="h-14 w-3/4 rounded bg-black/10" />
            <div className="h-20 w-full rounded bg-black/5" />
            <div className="flex gap-3 pt-2">
              <div className="h-12 w-44 rounded-md bg-black/10" />
              <div className="h-12 w-40 rounded-md bg-black/10" />
            </div>
          </div>
          <div className="aspect-[4/3] w-full rounded-xl bg-black/10 lg:col-span-6" />
        </div>
      </div>
    </div>
  );
}
