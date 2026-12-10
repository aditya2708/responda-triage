#!/usr/bin/env sh
# Development only: beri user aplikasi izin membuat shadow database
# agar `prisma migrate dev` bisa berjalan di mesin lokal.
mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" --protocol=socket <<EOSQL
GRANT ALL PRIVILEGES ON *.* TO '${MYSQL_USER}'@'%';
FLUSH PRIVILEGES;
EOSQL
