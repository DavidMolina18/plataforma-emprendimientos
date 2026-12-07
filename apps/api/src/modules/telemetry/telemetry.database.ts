import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@plataforma/shared';
import { getSupabaseDbAdmin } from '../../config/supabase';

export type TelemetryInsert = {
  business_id: string;
  event_type: 'profile_view' | 'qr_scan' | 'whatsapp_click' | 'directions_click';
  source: string;
  metadata: Record<string, unknown>;
};

export type TelemetryRow = {
  day: string;
  profile_views: number | string;
  qr_scans: number | string;
  whatsapp_clicks: number | string;
  directions_clicks: number | string;
};

// API-local extension of the user-supplied schema, not remote schema generation.
type TelemetryDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Tables' | 'Functions'> & {
    Tables: Database['public']['Tables'] & {
      business_telemetry_events: {
        Row: TelemetryInsert & { id: string; created_at: string };
        Insert: TelemetryInsert;
        Update: Partial<TelemetryInsert>;
        Relationships: [{
          foreignKeyName: 'business_telemetry_events_business_id_fkey';
          columns: ['business_id'];
          isOneToOne: false;
          referencedRelation: 'businesses';
          referencedColumns: ['id'];
        }];
      };
    };
    Functions: Database['public']['Functions'] & {
      get_business_telemetry: {
        Args: { p_business_id: string; p_days: number };
        Returns: TelemetryRow[];
      };
    };
  };
};

export function telemetryDb(): SupabaseClient<TelemetryDatabase> {
  return getSupabaseDbAdmin() as unknown as SupabaseClient<TelemetryDatabase>;
}
