import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import SiteCrewMap from '@/components/worker/SiteCrewMap';
import { SiteCrewMember } from '@/utils/siteCrew';

jest.mock('react-native-maps', () => ({
  __esModule: true,
  default: 'MapView',
  Marker: 'MapMarker',
  PROVIDER_GOOGLE: 'google',
}));

const now = Date.now();
const member: SiteCrewMember = {
  id: 'crew-1',
  name: 'Aman Joshi',
  role: 'Worker',
  color: '#ee9320',
  status: 'here',
  position: { lat: 27.7, lng: 85.3, lastFixAt: now },
};

it('uses the photo as a tappable pin and falls back to initials when it cannot load', () => {
  const onSelectMember = jest.fn();
  const person = { ...member, avatar: 'data:image/jpeg;base64,avatar' };
  render(<SiteCrewMap crew={[person]} now={now} onSelectMember={onSelectMember} />);

  const photo = screen.getByLabelText("Aman Joshi's photo");
  expect(photo).toHaveProp('source', { uri: person.avatar });
  fireEvent.press(screen.UNSAFE_getByProps({ identifier: person.id }));
  expect(onSelectMember).toHaveBeenCalledWith(person);

  fireEvent(photo, 'error', { nativeEvent: { error: 'Unable to decode' } });
  expect(screen.queryByLabelText("Aman Joshi's photo")).toBeNull();
  expect(screen.getByText('AJ')).toBeOnTheScreen();
});

it('shows initials for a missing photo and keeps the no-signal marker faded', () => {
  render(<SiteCrewMap crew={[{ ...member, status: 'noSignal' }]} now={now} />);

  expect(screen.getByText('AJ')).toBeOnTheScreen();
  expect(screen.UNSAFE_getByProps({ identifier: member.id })).toHaveProp('opacity', 0.55);
});
