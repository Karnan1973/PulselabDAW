import React, { useRef, useState } from 'react';

interface KnobProps {
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  size?: number;
  label?: string;
  unit?: string;
  color?: string;
  bipolar?: boolean;
  step?: number;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
}

export const Knob: React.FC<KnobProps> = ({
  value,
  min,
  max,
  defaultValue,
  size = 32,
  label,
  unit = '',
  color = '#f07b2f',
  bipolar = false,
  formatValue,
  onChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);
  const startVal = useRef(value);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = max === min ? 0 : (clamped - min) / (max - min);
  // Sweep from -135 deg to +135 deg
  const angle = -135 + norm * 270;
  const startAngle = bipolar ? 0 : -135;

  const r = size * 0.39;
  const cx = size / 2;
  const cy = size / 2;

  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (a1: number, a2: number) => {
    const s = Math.min(a1, a2);
    const e = Math.max(a1, a2);
    if (e - s < 0.5) return '';
    const p1 = polar(s);
    const p2 = polar(e);
    const largeArc = e - s > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y}`;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    startY.current = e.clientY;
    startVal.current = clamped;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dy = startY.current - e.clientY;
    const sensitivity = e.shiftKey ? 450 : 140;
    const next = Math.max(min, Math.min(max, startVal.current + (dy / sensitivity) * (max - min)));
    onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragging) return;
    setDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 1 : -1;
    const stepAmt = (max - min) * (e.shiftKey ? 0.01 : 0.04);
    onChange(Math.max(min, Math.min(max, clamped + delta * stepAmt)));
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (defaultValue !== undefined) {
      onChange(defaultValue);
    }
  };

  const pointerEnd = {
    x: cx + (size * 0.25) * Math.cos(((angle - 90) * Math.PI) / 180),
    y: cy + (size * 0.25) * Math.sin(((angle - 90) * Math.PI) / 180),
  };

  const displayStr = formatValue ? formatValue(clamped) : `${clamped.toFixed(max - min <= 2 ? 2 : 0)}${unit}`;

  return (
    <div className="inline-flex flex-col items-center gap-0.5 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label || 'Parameter knob'}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(clamped.toFixed(2))}
        title={`${label ? `${label}: ` : ''}${displayStr} (Drag or scroll, double-click to reset)`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        onKeyDown={(e) => {
          const stepAmt = (max - min) * 0.05;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(max, clamped + stepAmt));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(min, clamped - stepAmt));
          }
        }}
        className={`relative rounded-full cursor-ns-resize focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f07b2f] ${
          dragging ? 'scale-105' : ''
        } transition-transform duration-100`}
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Track background arc */}
          <path
            d={describeArc(-135, 135)}
            fill="none"
            stroke="#0e1014"
            strokeWidth={Math.max(2, size * 0.08)}
            strokeLinecap="round"
          />
          {/* Value arc */}
          <path
            d={describeArc(startAngle, angle)}
            fill="none"
            stroke={color}
            strokeWidth={Math.max(2, size * 0.085)}
            strokeLinecap="round"
          />
          {/* Knob metallic cap */}
          <circle
            cx={cx}
            cy={cy}
            r={size * 0.29}
            fill="#282d36"
            stroke="#101216"
            strokeWidth={1.2}
          />
          <circle
            cx={cx}
            cy={cy}
            r={size * 0.23}
            fill="#323844"
          />
          {/* Indicator notch */}
          <line
            x1={cx}
            y1={cy}
            x2={pointerEnd.x}
            y2={pointerEnd.y}
            stroke={dragging ? '#ffffff' : '#e6ebf2'}
            strokeWidth={Math.max(1.5, size * 0.055)}
            strokeLinecap="round"
          />
        </svg>
      </div>
      {label && (
        <span className="text-[10px] leading-none text-[#8e98a8] whitespace-nowrap truncate max-w-[56px]">
          {dragging ? displayStr : label}
        </span>
      )}
    </div>
  );
};
