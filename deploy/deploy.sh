#!/bin/bash
# Cài / cập nhật toàn bộ hệ thống trên server Ubuntu (một máy chạy cả Ryu, Mininet, backend, frontend)
# Yêu cầu sẵn: ~/SDN_Project (code + backend/.env), ~/ryu_env, backend/venv, frontend/node_modules
# Cách dùng: sudo bash ~/SDN_Project/deploy/deploy.sh [--no-build]
set -euo pipefail
PROJECT=/home/huyadmin/SDN_Project
DEPLOY="$PROJECT/deploy"

if [ "${1:-}" != "--no-build" ]; then
    echo "== Build frontend"
    sudo -u huyadmin bash -c "cd $PROJECT/frontend && npm run build" > /tmp/sdn-build.log 2>&1 || { tail -20 /tmp/sdn-build.log; exit 1; }
fi

echo "== Frontend -> /var/www/sdn"
mkdir -p /var/www/sdn
rsync -a --delete "$PROJECT/frontend/dist/" /var/www/sdn/

echo "== nginx"
cp "$DEPLOY/nginx-sdn.conf" /etc/nginx/sites-available/sdn
ln -sf ../sites-available/sdn /etc/nginx/sites-enabled/sdn
rm -f /etc/nginx/sites-enabled/default
nginx -t -q
systemctl reload-or-restart nginx

echo "== systemd"
cp "$DEPLOY/sdn-lab.service" "$DEPLOY/sdn-backend.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable -q sdn-lab sdn-backend nginx
systemctl restart sdn-lab
systemctl restart sdn-backend
sleep 3
systemctl --no-pager --lines=0 status sdn-lab sdn-backend nginx | grep -E '●|Active'
