'use client';

import { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { START_TIME_OPTIONS, END_TIME_OPTIONS } from '@/lib/time-formats';
import { getScheduleBlock, type ScheduleBlock } from '@/lib/schedule-blocks';
import { getShiftRotation } from '@/lib/shift-rotation';
import { poolForDate } from '@/lib/preceptor-rotation';
import { SHIFT_LEAD_TIME_MESSAGE, tomorrowInEastern } from '@/lib/schedule-dates';

interface PreceptorOption {
  id: string;
  full_name: string;
  shift: 'first' | 'second' | 'third' | null;
  is_active: boolean;
}

interface Schedule {
  id: string;
  date: string;
  shift_type: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  start_time?: string | null;
  end_time?: string | null;
}

interface ShiftModalProps {
  open: boolean;
  onClose: () => void;
  date: string | null;
  schedules: Schedule[];
  classStartDate?: string | null;
  rideTimeEndDate?: string | null;
  blocks?: ScheduleBlock[];
  onDateChange?: (date: string) => void;
  onSubmit: (shiftType: 'full' | 'day' | 'custom', startTime: string, endTime: string) => void;
  preceptors?: PreceptorOption[];
  earliestDate?: string;
}

const CUSTOM_DEFAULT_START = '7:00 AM';

export function ShiftModal({ open, onClose, date, schedules, classStartDate, rideTimeEndDate, blocks = [], onDateChange, onSubmit, preceptors = [], earliestDate }: ShiftModalProps) {
  const [selected, setSelected] = useState<'full' | 'day' | 'custom'>('full');
  const [customStart, setCustomStart] = useState(CUSTOM_DEFAULT_START);
  const [customEnd, setCustomEnd] = useState('7:00 PM');
  const [selectedDate, setSelectedDate] = useState(date || '');

  useEffect(() => {
    if (date) setSelectedDate(date);
  }, [date]);

  const earliest = earliestDate ?? tomorrowInEastern();
  const minDate = classStartDate && classStartDate > earliest ? classStartDate : earliest;
  const selectedTooSoon = !!selectedDate && selectedDate < earliest;

  const handleDateChange = (value: string) => {
    setSelectedDate(value);
    onDateChange?.(value);
  };

  const handleSubmit = () => {
    if (!selectedDate || selectedTooSoon) return;
    if (selected === 'day') {
      onSubmit('day', '7:00 AM', '7:00 PM');
    } else if (selected === 'full') {
      onSubmit('full', '7:00 AM', '10:00 PM');
    } else {
      onSubmit('custom', customStart, customEnd);
    }
    setSelected('full');
    setCustomStart(CUSTOM_DEFAULT_START);
    setCustomEnd('7:00 PM');
  };

  const showNag = selected === 'custom' && customStart !== CUSTOM_DEFAULT_START;
  const selectedBlock = getScheduleBlock(blocks, selectedDate);
  const workingPreceptors = selectedDate ? poolForDate(selectedDate, preceptors) : [];
  const rotation = selectedDate ? getShiftRotation(selectedDate) : null;

  return (
    <Modal open={open} onClose={onClose} title="Request Shift">
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
        <input
          type="date"
          value={selectedDate}
          min={minDate}
          max={rideTimeEndDate ?? undefined}
          onChange={(e) => handleDateChange(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:ring-2 focus:ring-wfd-crimson focus:border-transparent"
        />
        <p className="mt-1 text-xs text-gray-500">{SHIFT_LEAD_TIME_MESSAGE}</p>
        {selectedTooSoon && (
          <p className="mt-1 text-xs font-semibold text-wfd-crimson">Choose tomorrow or later to continue.</p>
        )}
      </div>

      {selectedDate && (
        <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Working this day{rotation ? ` — ${rotation.label}` : ''}
          </p>
          <p className="mt-1 text-sm text-gray-700">
            {workingPreceptors.length > 0
              ? workingPreceptors.map((p) => p.full_name).join(', ')
              : 'No preceptors listed for this day.'}
          </p>
        </div>
      )}

      <div className="space-y-3 mb-6">
        {selectedBlock && (
          <p className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
            This date is unavailable for scheduling.{selectedBlock.reason ? ` ${selectedBlock.reason}` : ''}
          </p>
        )}
        <label
          className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
            selected === 'day'
              ? 'border-wfd-crimson bg-wfd-crimson/5'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <input
            type="radio"
            name="shiftType"
            value="day"
            checked={selected === 'day'}
            onChange={() => setSelected('day')}
            className="text-wfd-crimson focus:ring-wfd-crimson"
          />
          <div>
            <div className="font-medium text-wfd-charcoal text-sm">Day Shift</div>
            <div className="text-xs text-gray-500">7:00 AM – 7:00 PM</div>
          </div>
        </label>

        <label
          className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
            selected === 'full'
              ? 'border-wfd-crimson bg-wfd-crimson/5'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <input
            type="radio"
            name="shiftType"
            value="full"
            checked={selected === 'full'}
            onChange={() => setSelected('full')}
            className="text-wfd-crimson focus:ring-wfd-crimson"
          />
          <div>
            <div className="font-medium text-wfd-charcoal text-sm">Extended Shift</div>
            <div className="text-xs text-gray-500">7:00 AM – 10:00 PM</div>
          </div>
        </label>

        <label
          className={`block p-3 rounded-lg border transition-colors ${
            selected === 'custom'
              ? 'border-wfd-crimson bg-wfd-crimson/5'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setSelected('custom')}>
            <input
              type="radio"
              name="shiftType"
              value="custom"
              checked={selected === 'custom'}
              onChange={() => setSelected('custom')}
              className="text-wfd-crimson focus:ring-wfd-crimson"
            />
            <div className="font-medium text-wfd-charcoal text-sm">Custom</div>
          </div>

          {selected === 'custom' && (
            <div className="mt-3 ml-7 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Start Time</label>
                <select
                  value={customStart}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setCustomStart(nextStart);
                    if (END_TIME_OPTIONS.indexOf(customEnd) <= END_TIME_OPTIONS.indexOf(nextStart)) {
                      setCustomEnd(END_TIME_OPTIONS[END_TIME_OPTIONS.indexOf(nextStart) + 1]);
                    }
                  }}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-wfd-charcoal focus:border-wfd-crimson focus:ring-1 focus:ring-wfd-crimson"
                >
                  {START_TIME_OPTIONS.map((t) => (
                    <option
                      key={t}
                      value={t}
                      className={t === CUSTOM_DEFAULT_START ? 'font-bold' : ''}
                    >
                      {t === CUSTOM_DEFAULT_START ? `07:00 (recommended)` : t}
                    </option>
                  ))}
                </select>
                {showNag && (
                  <p className="mt-1 text-xs text-amber-600">
                    The shift starts at 0700. The best student experience would be to arrive at that time.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">End Time</label>
                <select
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-wfd-charcoal focus:border-wfd-crimson focus:ring-1 focus:ring-wfd-crimson"
                >
                  {END_TIME_OPTIONS.filter((t) => END_TIME_OPTIONS.indexOf(t) > END_TIME_OPTIONS.indexOf(customStart)).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </label>
      </div>
      <div className="flex gap-3">
        <Button variant="secondary" onClick={onClose} className="flex-1">
          Cancel
        </Button>
        <Button onClick={handleSubmit} disabled={!!selectedBlock || !selectedDate || selectedTooSoon} className="flex-1">
          Confirm Request
        </Button>
      </div>
    </Modal>
  );
}
