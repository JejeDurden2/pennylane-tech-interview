import { Clock, Star, Check, CircleAlert } from 'lucide-react';
import type { SearchResult } from '@/lib/types';
import { cn } from '@/lib/utils';

const HIGH_COVERAGE_THRESHOLD = 0.8;

interface RecipeCardProps {
  recipe: SearchResult;
}

export function RecipeCard({ recipe }: RecipeCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-medium leading-snug">{recipe.title}</h3>
        {recipe.category && (
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
            {recipe.category}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Clock className="size-3.5" />
          {recipe.totalTime}
        </span>
        <span className="flex items-center gap-1">
          <Star className="size-3.5 fill-amber-400 text-amber-400" />
          {recipe.rating.toFixed(1)}
        </span>
        {recipe.coverage > 0 && (
          <span
            className={cn(
              'flex items-center gap-1',
              recipe.coverage >= HIGH_COVERAGE_THRESHOLD && 'text-emerald-600',
            )}
          >
            {Math.round(recipe.coverage * 100)}% match
          </span>
        )}
      </div>

      {recipe.matchedIngredients.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {recipe.matchedIngredients.map((ingredient) => (
            <span
              key={ingredient}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700"
            >
              <Check className="size-3" />
              {ingredient}
            </span>
          ))}
        </div>
      )}

      {recipe.missingIngredients.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {recipe.missingIngredients.map((ingredient) => (
            <span
              key={ingredient}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
            >
              <CircleAlert className="size-3" />
              {ingredient}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
