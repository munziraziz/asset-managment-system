/**
 * Sidebar menus for the Manager, Reporting Manager and Employee areas.
 * (The Admin menu lives in AdminLayout.jsx.) `counts` are the live badge numbers.
 */
import {
  IconAssign,
  IconAssets,
  IconDashboard,
  IconRequests,
  IconReturns,
  IconTeam,
} from '../ui/icons';

const crumbsFrom = (root, home, labels) => (pathname) => {
  const section = pathname.split('/')[2] || 'dashboard';
  return [{ label: root, to: home }, { label: labels[section] || section }];
};

export const managerNav = (counts = {}) => {
  const labels = {
    dashboard: 'My team',
    'assign-asset': 'Request from RM',
    requests: 'Team requests',
    returns: 'Return requests',
  };
  return {
    sections: [
      {
        title: 'Manager',
        items: [
          { to: '/manager/dashboard', label: 'My team', icon: IconTeam },
          { to: '/manager/assign-asset', label: 'Request from RM', icon: IconAssign },
          { to: '/manager/requests', label: 'Team requests', icon: IconRequests, badge: counts.requests },
          { to: '/manager/returns', label: 'Return requests', icon: IconReturns, badge: counts.returns },
        ],
      },
    ],
    crumbs: crumbsFrom('Manager', '/manager/dashboard', labels),
  };
};

export const rmNav = (counts = {}) => {
  const labels = { dashboard: 'Department', requests: 'Requests', returns: 'Returns & fines' };
  return {
    sections: [
      {
        title: 'Reporting manager',
        items: [
          { to: '/reporting-manager/dashboard', label: 'Department', icon: IconDashboard },
          { to: '/reporting-manager/requests', label: 'Requests', icon: IconRequests, badge: counts.requests },
          { to: '/reporting-manager/returns', label: 'Returns & fines', icon: IconReturns, badge: counts.returns },
        ],
      },
    ],
    crumbs: crumbsFrom('Reporting manager', '/reporting-manager/dashboard', labels),
  };
};

export const employeeNav = (counts = {}) => {
  const labels = { dashboard: 'My assets', 'my-requests': 'My requests' };
  return {
    sections: [
      {
        title: 'My workspace',
        items: [
          { to: '/employee/dashboard', label: 'My assets', icon: IconAssets },
          { to: '/employee/my-requests', label: 'My requests', icon: IconRequests, badge: counts.requests },
        ],
      },
    ],
    crumbs: crumbsFrom('My workspace', '/employee/dashboard', labels),
  };
};
