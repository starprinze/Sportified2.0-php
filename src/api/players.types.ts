export interface PlayerRow {
  id: string;
  team_id: string;
  event_id: string;
  name: string;
  jersey_number: number | null;
  position: string | null;
  photo_url: string | null;
  is_captain: boolean;
}

export interface PlayerInput {
  name: string;
  jersey_number?: number | null;
  position?: string | null;
  photo_url?: string | null;
  is_captain?: boolean;
}
