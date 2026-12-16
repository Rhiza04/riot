// Fractal noise is tinted to the secondary blue (#1133f0) and blurred so it reads as smoke, not grain.
export function SmokeBackground() {
  return (
    <div aria-hidden className="smoke pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg className="absolute inset-0 size-full" xmlns="http://www.w3.org/2000/svg">
        <filter id="smoke-filter" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.0028 0.0055" numOctaves="4" seed="11" />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 0.067
                    0 0 0 0 0.2
                    0 0 0 0 0.94
                    1.7 0 0 0 -0.62"
          />
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <rect width="100%" height="100%" filter="url(#smoke-filter)" />
      </svg>
    </div>
  )
}
