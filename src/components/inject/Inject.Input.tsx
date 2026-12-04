import React, { useEffect, useState, useRef } from 'react';

interface InjectElementDraggableInputProps {
  type?: boolean;
  value: number | string;
  setValue: (value: number) => void;
}

const InjectElementDraggableInput = ({ type = false, value, setValue }: InjectElementDraggableInputProps) => {
  const ref = useRef<HTMLInputElement>(null);
  const dragging = useRef<any>(false);
  const startX = useRef<any>(0);
  const startValue = useRef<any>(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    dragging.current = true;
    startX.current = e.clientX;
    startValue.current = value;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!dragging.current) return;
    const delta = e.clientX - startX.current;
    let newValue = Math.max(type ? 1 : 0, Math.min(type ? 999999 : 240, startValue.current + delta));
    setValue(Math.round(newValue));
  };

  const handleMouseUp = () => {
    dragging.current = false;
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  return (
    <>
      <input
        type="number"
        onMouseDown={handleMouseDown}
        ref={ref}
        className="viewEditorContainer outline-none w-full px-1 py-0.5 bg-transparent focus:outline-none text-sm text-kiwi-elements-textSecondary cursor-ew-resize"
        value={value}
        min={0}
        max={type ? 999999 : 240}
        onChange={(e) => setValue(Math.max(type ? 1 : 0, Math.min(type ? 999999 : 240, Number(e.target.value))))}
      />
    </>
  );
};

export default InjectElementDraggableInput;
