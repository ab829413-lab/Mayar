import React from 'react';

interface ArtifactCodeProps {
  code: string;
  extension?: string;
  className?: string;
}

/**
 * Renders mixed Arabic + numeric indicator artifact codes cleanly in RTL
 * without browser BiDi reordering or monospace Arabic fallback glitches.
 */
export const ArtifactCode: React.FC<ArtifactCodeProps> = ({
  code,
  extension,
  className = '',
}) => {
  const underscoreIdx = code.indexOf('_');
  if (underscoreIdx === -1) {
    return <span className={className}>{code}{extension ? `.${extension}` : ''}</span>;
  }

  const indPart = code.slice(0, underscoreIdx);
  const restPart = code.slice(underscoreIdx + 1);

  return (
    <span
      dir="rtl"
      className={`inline-flex flex-wrap items-baseline gap-0 font-sans text-xs ${className}`}
    >
      <bdi dir="ltr" className="font-mono font-semibold tabular-nums">
        {indPart}
      </bdi>
      <span>_</span>
      <bdi dir="rtl">{restPart}</bdi>
      {extension ? (
        <bdi dir="ltr" className="font-mono opacity-80">
          .{extension}
        </bdi>
      ) : null}
    </span>
  );
};
