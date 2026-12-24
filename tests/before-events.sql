
CREATE TABLE public.audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "timestamp" timestamp with time zone DEFAULT now() NOT NULL,
    user_email text DEFAULT ''::text NOT NULL,
    action text DEFAULT ''::text NOT NULL,
    entity text DEFAULT ''::text NOT NULL,
    entity_id text DEFAULT ''::text NOT NULL,
    before_json jsonb,
    after_json jsonb
);

CREATE SEQUENCE public.booking_id_seq
    START WITH 10001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.bookings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id integer DEFAULT nextval('public.booking_id_seq'::regclass),
    room_no text DEFAULT ''::text NOT NULL,
    room_id uuid,
    guest_name text NOT NULL,
    gender text DEFAULT 'Male'::text NOT NULL,
    age_category text DEFAULT 'Adult'::text NOT NULL,
    contact text DEFAULT ''::text NOT NULL,
    city text DEFAULT ''::text NOT NULL,
    check_in date,
    check_out date,
    est_check_in date,
    est_check_out date,
    days_stay integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'Reserved'::text NOT NULL,
    booking_type text DEFAULT 'Walk-In'::text NOT NULL,
    pillow integer DEFAULT 0 NOT NULL,
    blanket integer DEFAULT 0 NOT NULL,
    mattress integer DEFAULT 0 NOT NULL,
    created_by text DEFAULT ''::text NOT NULL,
    updated_by text DEFAULT ''::text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT bookings_status_check CHECK ((status = ANY (ARRAY['Checked In'::text, 'Reserved'::text, 'Checked Out'::text, 'Cancelled'::text])))
);

CREATE TABLE public.error_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    "timestamp" timestamp with time zone DEFAULT now() NOT NULL,
    user_email text DEFAULT ''::text NOT NULL,
    message text DEFAULT ''::text NOT NULL,
    stack text DEFAULT ''::text NOT NULL,
    browser text DEFAULT ''::text NOT NULL
);

CREATE TABLE public.maintenance_tickets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    date_reported date DEFAULT CURRENT_DATE NOT NULL,
    room_no text DEFAULT ''::text NOT NULL,
    category text DEFAULT 'Other'::text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    priority text DEFAULT 'Medium'::text NOT NULL,
    reported_by text DEFAULT ''::text NOT NULL,
    assigned_to text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'Reported'::text NOT NULL,
    start_date date,
    end_date date,
    comments text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.rooms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    number text NOT NULL,
    dorm_name text DEFAULT ''::text NOT NULL,
    type text DEFAULT 'General'::text NOT NULL,
    floor integer DEFAULT 1 NOT NULL,
    capacity integer DEFAULT 2 NOT NULL,
    status text DEFAULT 'Available'::text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.settings (
    key text NOT NULL,
    value jsonb DEFAULT 'null'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.staff (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    role text DEFAULT ''::text NOT NULL,
    department text DEFAULT 'Front Office'::text NOT NULL,
    email text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    shift text DEFAULT 'Morning'::text NOT NULL,
    status text DEFAULT 'Active'::text NOT NULL,
    join_date text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    role text DEFAULT 'Viewer'::text NOT NULL,
    permissions jsonb DEFAULT '{}'::jsonb NOT NULL,
    force_change_pw boolean DEFAULT true NOT NULL,
    failed_attempts integer DEFAULT 0 NOT NULL,
    locked_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_role_check CHECK ((role = ANY (ARRAY['Owner'::text, 'Editor'::text, 'Viewer'::text])))
);

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_booking_id_key UNIQUE (booking_id);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.error_logs
    ADD CONSTRAINT error_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.maintenance_tickets
    ADD CONSTRAINT maintenance_tickets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_number_key UNIQUE (number);

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (key);

ALTER TABLE ONLY public.staff
    ADD CONSTRAINT staff_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

CREATE INDEX idx_audit_time ON public.audit_logs USING btree ("timestamp" DESC);

CREATE INDEX idx_bookings_active ON public.bookings USING btree (room_no) WHERE ((deleted_at IS NULL) AND (status = ANY (ARRAY['Checked In'::text, 'Reserved'::text])));

CREATE INDEX idx_bookings_check_in ON public.bookings USING btree (check_in DESC);

CREATE INDEX idx_bookings_check_out ON public.bookings USING btree (check_out DESC);

CREATE INDEX idx_maint_room ON public.maintenance_tickets USING btree (room_no);

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE SET NULL;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.maintenance_tickets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

