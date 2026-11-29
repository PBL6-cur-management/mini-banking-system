import { TextField } from '../../shared/ui/TextField';
import { presetRange, StatementPreset, type StatementRange } from './statement-range';

export function StatementFilter({ value, onChange }: { value: StatementRange; onChange: (range: StatementRange) => void }) {
  return <div className="my-4 flex flex-wrap items-end gap-3">
    <label className="text-sm">Khoảng thời gian
      <select className="mt-1 block h-11 rounded-lg border border-gray-300 px-3" value={value.preset}
        onChange={(event) => { const preset = event.target.value as StatementPreset; onChange({ ...value, preset, ...(presetRange(preset) ?? {}) }); }}>
        <option value={StatementPreset.LAST_7}>7 ngày qua</option><option value={StatementPreset.LAST_30}>30 ngày qua</option>
        <option value={StatementPreset.THIS_MONTH}>Tháng này</option><option value={StatementPreset.CUSTOM}>Tùy chọn</option>
      </select>
    </label>
    {value.preset === StatementPreset.CUSTOM && <>
      <TextField label="Từ ngày" type="date" value={value.from ?? ''} max={value.to} onChange={(event) => onChange({ ...value, from: event.target.value || undefined })} />
      <TextField label="Đến ngày" type="date" value={value.to ?? ''} min={value.from} onChange={(event) => onChange({ ...value, to: event.target.value || undefined })} />
    </>}
  </div>;
}
