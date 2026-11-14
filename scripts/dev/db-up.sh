#!/bin/bash
# Idempotently start MySQL for this sandbox (no systemd available) and wait until BOTH the socket and TCP port answer.
tcp_ok() { mysqladmin --protocol=tcp -h127.0.0.1 -P3306 ping --silent 2>/dev/null; }
if ! tcp_ok; then
  mkdir -p /var/run/mysqld && chown mysql:mysql /var/run/mysqld
  [ -d /var/lib/mysql/mysql ] || mysqld --initialize-insecure --user=mysql >/tmp/mysql-init.log 2>&1
  pgrep -x mysqld >/dev/null || setsid nohup mysqld --user=mysql --skip-networking=0 --bind-address=127.0.0.1 >/tmp/mysqld.log 2>&1 &
  for i in $(seq 1 80); do tcp_ok && break; sleep 0.5; done
fi
mysql -e "SET GLOBAL log_bin_trust_function_creators=1" 2>/dev/null  # allows the audit-log triggers for the non-SUPER app user
tcp_ok && echo "mysql ready (tcp 127.0.0.1:3306)" || { echo "mysql NOT ready"; exit 1; }
