import { axeViolations } from '@kit/web-testing/dom';
import { render, screen } from '@testing-library/react';
import { SectionEditorCard } from '../index';

const renderCard = () =>
  render(
    <SectionEditorCard.Root>
      <SectionEditorCard.Header kind="Text">Welcome</SectionEditorCard.Header>
      <SectionEditorCard.Preview>preview</SectionEditorCard.Preview>
      <SectionEditorCard.Group title="Source">
        <input aria-label="Where from" />
      </SectionEditorCard.Group>
    </SectionEditorCard.Root>
  );

describe('apps/client/studio: SectionEditorCard', () => {
  it('names the section and its kind, and groups the fields under a legend', async () => {
    renderCard();

    expect(screen.getByText('Welcome')).toBeInTheDocument();
    expect(screen.getByText('Text')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Source' })).toContainElement(
      screen.getByLabelText('Where from')
    );
    expect(await axeViolations()).toEqual([]);
  });
});
