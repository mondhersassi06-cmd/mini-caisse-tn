import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://iqnrsitwaykrrgjxhhsr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlxbnJzaXR3YXlrcnJnanhoaHNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3MDgxMTgsImV4cCI6MjExMzI4NDExOH0.Usbxy7ToWY0kYB0lpDcFsOudt45N8uptLdjtXcrcJCw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);