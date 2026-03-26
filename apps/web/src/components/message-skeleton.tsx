export function MessageSkeleton() {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 fill-mode-both flex justify-start">
      <div className="flex flex-col gap-2.5 rounded-2xl rounded-bl-md bg-secondary px-4 py-4">
        <div className="h-3 w-52 animate-pulse rounded-full bg-muted-foreground/15" />
        <div className="h-3 w-36 animate-pulse rounded-full bg-muted-foreground/15" />
        <div className="h-3 w-44 animate-pulse rounded-full bg-muted-foreground/15" />
      </div>
    </div>
  );
}
