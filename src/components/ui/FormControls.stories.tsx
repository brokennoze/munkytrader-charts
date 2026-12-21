import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox } from './Checkbox';
import { FormField } from './FormField';
import { Input } from './Input';
import { Select } from './Select';
import { Textarea } from './Textarea';

const meta: Meta = {
  title: 'UI/Form Controls',
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj;

export const Showcase: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-4 rounded-lg border border-[#2a2e39] bg-[#1e222d] p-4">
      <FormField label="Symbol" hint="e.g. BTC-USD or ETH-USD">
        <Input fullWidth placeholder="Search symbol..." defaultValue="BTC-USD" />
      </FormField>

      <FormField label="EMA Length (dark spin buttons)">
        <Input fullWidth type="number" min={1} max={500} defaultValue={20} />
      </FormField>

      <FormField label="Source">
        <Select fullWidth defaultValue="close">
          <option value="close">CLOSE</option>
          <option value="open">OPEN</option>
          <option value="high">HIGH</option>
          <option value="low">LOW</option>
        </Select>
      </FormField>

      <FormField label="Alert Message" error="Message cannot be empty">
        <Textarea fullWidth rows={3} placeholder="Optional alert message..." />
      </FormField>

      <Checkbox label="Show grid lines" defaultChecked />
    </div>
  ),
};
