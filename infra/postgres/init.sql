CREATE USER identity_user WITH PASSWORD 'identity_pass';
CREATE DATABASE identity_db OWNER identity_user;
REVOKE ALL ON DATABASE identity_db FROM PUBLIC;

CREATE USER account_user WITH PASSWORD 'account_pass';
CREATE DATABASE account_db OWNER account_user;
REVOKE ALL ON DATABASE account_db FROM PUBLIC;

CREATE USER transaction_user WITH PASSWORD 'transaction_pass';
CREATE DATABASE transaction_db OWNER transaction_user;
REVOKE ALL ON DATABASE transaction_db FROM PUBLIC;

CREATE USER payment_user WITH PASSWORD 'payment_pass';
CREATE DATABASE payment_db OWNER payment_user;
REVOKE ALL ON DATABASE payment_db FROM PUBLIC;

CREATE USER report_user WITH PASSWORD 'report_pass';
CREATE DATABASE report_db OWNER report_user;
REVOKE ALL ON DATABASE report_db FROM PUBLIC;
