import { Music } from "lucide-react";

export function HymnalView() {
  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-100 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
        <Music className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Himnario
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
        Sección preparada para cargar las pistas de audio y las imágenes de las
        letras de los himnos en la siguiente etapa.
      </p>
    </div>
  );
}
