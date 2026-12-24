import { ActiveProfile } from '../../store/useActiveProfileStore';

export type ProfileData = ActiveProfile;

export interface WhosWatchingPageProps {
    onSelectProfile?: (profile: ProfileData) => void;
}
