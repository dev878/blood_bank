import { useMemo } from 'react';

const GRID_SIZE = 21;

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isFinderModule(r, c) {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= GRID_SIZE - 7;
  const inBottomLeft = r >= GRID_SIZE - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function finderValue(r, c) {
  const lr = r >= GRID_SIZE - 7 ? r - (GRID_SIZE - 7) : r;
  const lc = c >= GRID_SIZE - 7 ? c - (GRID_SIZE - 7) : c;
  if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
  if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
  return false;
}

function isSeparator(r, c) {
  if (r === 7 && (c < 8 || c >= GRID_SIZE - 8)) return true;
  if (c === 7 && (r < 8 || r >= GRID_SIZE - 8)) return true;
  if (r === GRID_SIZE - 8 && c < 8) return true;
  if (c === GRID_SIZE - 8 && r < 8) return true;
  return false;
}

function buildMatrix(payload) {
  const seedBase = hashString(payload);
  let state = seedBase || 1;
  const nextBit = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % 2 === 1;
  };

  const matrix = Array.from({ length: GRID_SIZE }, () =>
    Array(GRID_SIZE).fill(false)
  );

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (isFinderModule(r, c)) {
        matrix[r][c] = finderValue(r, c);
      } else if (isSeparator(r, c)) {
        matrix[r][c] = false;
      } else if (r === 6 || c === 6) {
        matrix[r][c] = (r + c) % 2 === 0;
      } else if (r === GRID_SIZE - 8 && c === 8) {
        matrix[r][c] = true;
      } else {
        matrix[r][c] = nextBit();
      }
    }
  }
  return matrix;
}

export default function DonorQrMatrix({
  donorId,
  abhaId,
  bloodType,
  size = 132,
  className = '',
}) {
  const payload = `BLOODBRIDGE|DONOR:${donorId || '0'}|ABHA:${abhaId || 'NONE'}|TYPE:${bloodType || 'NA'}`;
  const matrix = useMemo(() => buildMatrix(payload), [payload]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`Donor verification QR matrix for ID ${donorId || 'unknown'}`}
      className={['bg-white p-1.5 border border-[#E5E5E5] rounded-lg', className]
        .filter(Boolean)
        .join(' ')}
    >
      <rect width={GRID_SIZE} height={GRID_SIZE} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width={1}
              height={1}
              fill="#1C1D20"
            />
          ) : null
        )
      )}
    </svg>
  );
}
