import { WAVE_SIZES } from '../data/spots.js';

const REGIONS = [
  { id: 'all', label: 'All' },
  { id: 'california', label: 'California' },
  { id: 'hawaii', label: 'Hawaii' },
  { id: 'northeast', label: 'Northeast' },
];

const SKILLS = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

export default function Controls({ prefs, onChange }) {
  const update = (key, value) => onChange((current) => ({ ...current, [key]: value }));

  return (
    <section className="controls" aria-label="Surf preferences">
      <label>
        Region
        <select value={prefs.region} onChange={(event) => update('region', event.target.value)}>
          {REGIONS.map((region) => (
            <option key={region.id} value={region.id}>
              {region.label}
            </option>
          ))}
        </select>
      </label>

      <label>
        Skill
        <select value={prefs.skill} onChange={(event) => update('skill', event.target.value)}>
          {SKILLS.map((skill) => (
            <option key={skill.id} value={skill.id}>
              {skill.label}
            </option>
          ))}
        </select>
      </label>

      <label>
        Wave size
        <select
          value={prefs.waveSizeId}
          onChange={(event) => update('waveSizeId', event.target.value)}
        >
          {WAVE_SIZES.map((size) => (
            <option key={size.id} value={size.id}>
              {size.label}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
