import { Field, Input } from '@kit/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SectionEditorCard } from '../index';

const meta = {
  title: 'Studio/SectionEditorCard',
  component: SectionEditorCard.Root,
  render: () => (
    <SectionEditorCard.Root className="w-[32rem]">
      <SectionEditorCard.Header kind="Text">Welcome</SectionEditorCard.Header>
      <SectionEditorCard.Preview>The section as the page draws it</SectionEditorCard.Preview>
      <SectionEditorCard.Group title="Presentation">
        <Field.Root>
          <Field.Label>Title</Field.Label>
          <Input defaultValue="Welcome" />
        </Field.Root>
      </SectionEditorCard.Group>
    </SectionEditorCard.Root>
  ),
} satisfies Meta<typeof SectionEditorCard.Root>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
