#!/bin/bash
# Idempotently start MySQL for this sandbox (no systemd available) and wait until it answers.
if ! mysqladmin ping --silent 2>/dev/null; then
  mkdir -p /var/run/mysqld && chown mysql:mysql /var/run/mysqld
  [ -d /var/lib/mysql/mysql ] || mysqld --initialize-insecure --user=mysql >/tmp/mysql-init.log 2>&1
  setsid nohup mysqld --user=mysql --skip-networking=0 --bind-address=127.0.0.1 >/tmp/mysqld.log 2>&1 &
  for i in $(seq 1 40); do mysqladmin ping --silent 2>/dev/null && break; sleep 0.5; done
fi
mysqladmin ping 2>&1
