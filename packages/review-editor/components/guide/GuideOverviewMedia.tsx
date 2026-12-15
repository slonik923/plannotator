import React from 'react';
import type { PRMetadata } from '@plannotator/shared/pr-types';
import type { PRArtifact } from '../../utils/prArtifacts';
import { ArtifactPreview } from '../../dock/panels/PRArtifactGallery';
import { PRArtifactIcon } from '../../dock/panels/PRArtifactIcon';

/**
 * The pictures and videos the pull request's description shows, in the order it shows them: the screenshots an
 * author adds so a reviewer sees the change before reading it. Documents (HTML, Markdown) stay in the Artifacts
 * panel, and so does what comments attach: the overview is about the change as its author presents it.
 */
export function overviewMediaArtifacts(artifacts: readonly PRArtifact[]): PRArtifact[] {
  return artifacts.filter((artifact) =>
    artifact.provenance.surface === 'description'
    && (artifact.kind === 'image' || artifact.kind === 'gif' || artifact.kind === 'video'));
}

/**
 * The description's screenshots as a row of tiles under the guide's overview, loaded through the review server
 * (a private repository's uploads need the reviewer's sign-in). A click opens the tile in the Artifacts panel, at
 * full size beside its context. Nothing is drawn when the description has none.
 */
export function GuideOverviewMedia({ artifacts, pr, onOpen }: {
  artifacts: readonly PRArtifact[];
  pr: PRMetadata;
  onOpen: (artifactId: string) => void;
}) {
  const media = overviewMediaArtifacts(artifacts);
  if (media.length === 0) return null;
  return (
    <section data-guide-overview-media="" aria-label="Screenshots from the pull request" className="mt-4">
      <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">From the pull request</h2>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {media.map((artifact) => (
          <button
            key={artifact.id}
            type="button"
            data-overview-media={artifact.id}
            aria-label={`Open ${artifact.name} in Artifacts`}
            title={artifact.name}
            onClick={() => onOpen(artifact.id)}
            className="group relative h-32 w-48 flex-none overflow-hidden rounded-md bg-card ring-1 ring-inset ring-border/55 transition-shadow hover:shadow-md hover:ring-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArtifactPreview artifact={artifact} provider={pr} />
            {artifact.kind !== 'image' && (
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/60 p-0.5 text-white">
                <PRArtifactIcon kind={artifact.kind} className="h-3.5 w-3.5" />
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
