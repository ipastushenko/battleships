-- Runs once when the Postgres volume is created.
-- A separate database for integration tests, so tests never touch dev data.
CREATE DATABASE battleship_test;
