import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { FormField } from './FormField';
import { Input } from './Input';

const meta: Meta<typeof Dialog> = {
  title: 'UI/Dialog',
  component: Dialog,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof Dialog>;

function DialogDemo() {
  const [open, setOpen] = useState(true);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        Open Dialog
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Chart Settings"
        maxWidthClass="max-w-[420px]"
      >
        <div className="flex flex-col gap-3">
          <FormField label="EMA Length">
            <Input fullWidth type="number" defaultValue={20} min={1} max={500} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Save
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export const Interactive: Story = {
  render: () => <DialogDemo />,
};
