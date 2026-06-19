-- Migration 001: add terms_accepted_version to users
-- Run this once in the Supabase Dashboard → SQL Editor
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_version text;
