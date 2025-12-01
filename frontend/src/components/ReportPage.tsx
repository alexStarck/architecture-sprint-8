import React, { useState, useEffect } from 'react';
import { useKeycloak } from '@react-keycloak/web';

interface User {
  id: number;
}

interface ReportData {
  customer_id: number;
  customer_name: string;
  prosthesis_type: string;
  report_period: string;
  avg_response_time: number;
  total_movements: number;
  battery_avg_level: number;
  signal_quality_avg: number;
  actuator_issues: number;
  sensor_issues: number;
  battery_issues: number;
}

const ReportPage: React.FC = () => {
  const { keycloak, initialized } = useKeycloak();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (initialized && keycloak.authenticated && keycloak.hasRealmRole('administrator')) {
      fetchUsers();
    }
  }, [initialized, keycloak.authenticated]);

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${process.env.REACT_APP_API_URL}/admin/users`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${keycloak.token}`,
          'Content-Type': 'application/json'
        }
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch users: ${response.status}`);
      }
      const data: User[] = await response.json();
      setUsers(data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to fetch users');
    }
  };

  const getReport = async () => {
    if (!keycloak?.token) {
      setErrorMessage('Not authenticated');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage(null);
      setReportData(null);

      const targetUserId = keycloak.hasRealmRole('administrator') ? selectedUserId : keycloak.tokenParsed?.preferred_username;

      if (!targetUserId) {
        setErrorMessage('No user selected');
        return;
      }

      const response = await fetch(
        `${process.env.REACT_APP_API_URL}/reports/${targetUserId}`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${keycloak.token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (!response.ok) {
        switch (response.status) {
          case 401:
            setErrorMessage('Authentication failed. Please login again.');
            keycloak.logout();
            return;
          case 403:
            setErrorMessage('Access denied. You do not have permission to view reports.');
            return;
          case 404:
            setErrorMessage('Report not found for this user.');
            return;
          default:
            throw new Error(`HTTP error! status: ${response.status}`);
        }
      }

      const data: ReportData = await response.json();
      setReportData(data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'An error occurred while fetching the report');
    } finally {
      setIsLoading(false);
    }
  };

  const formatNumber = (value: number, precision: number = 2): string => {
    return value.toFixed(precision);
  };

  if (!initialized) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  if (!keycloak.authenticated) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-100">
        <div className="p-8 bg-white rounded-lg shadow-md text-center">
          <h1 className="text-2xl font-bold mb-4">Prosthesis Analytics Dashboard</h1>
          <p className="mb-6 text-gray-600">Sign in to view your device performance analytics</p>
          <button
            onClick={() => keycloak.login()}
            className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition duration-200"
          >
            Login
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = keycloak.hasRealmRole('administrator');

  return (
    <div className="min-h-screen bg-gray-100 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">Device Performance Analytics</h1>
              <p className="text-gray-600 mt-2">Welcome, {keycloak.tokenParsed?.preferred_username || 'User'}</p>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-500">
                {keycloak.tokenParsed?.email}
              </span>
              <button
                onClick={() => keycloak.logout()}
                className="px-4 py-2 text-sm bg-gray-500 text-white rounded hover:bg-gray-600 transition duration-200"
              >
                Logout
              </button>
            </div>
          </div>

          {isAdmin && (
            <div className="mb-6">
              <h2 className="text-xl font-semibold mb-4">Select User ID</h2>
              <select
                onChange={(e) => setSelectedUserId(e.target.value)}
                value={selectedUserId || ''}
                className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Select a user ID --</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.id}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="mb-6">
            <button
              onClick={getReport}
              disabled={isLoading || (isAdmin && !selectedUserId)}
              className={`px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition duration-200 ${isLoading || (isAdmin && !selectedUserId) ? 'opacity-50 cursor-not-allowed' : ''
                }`}
            >
              {isLoading ? (
                <span className="flex items-center">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Loading Analytics...
                </span>
              ) : (
                isAdmin ? 'Load User Analytics' : 'Load My Analytics'
              )}
            </button>
          </div>

          {errorMessage && (
            <div className="mb-6 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">
              <div className="flex items-center">
                <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
                {errorMessage}
              </div>
            </div>
          )}

          {reportData && (
            <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
              <h2 className="text-2xl font-bold mb-4 text-gray-800">
                {isAdmin ? `Analytics for User ${selectedUserId}` : 'Your Analytics'}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-700 mb-2">Basic Information</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Customer Name:</span>
                        <span className="font-medium">{reportData.customer_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Customer ID:</span>
                        <span className="font-medium">{reportData.customer_id}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Prosthesis Type:</span>
                        <span className="font-medium">{reportData.prosthesis_type}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Report Period:</span>
                        <span className="font-medium">{reportData.report_period}</span>
                      </div>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-700 mb-2">Usage Summary</h3>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total Movements:</span>
                        <span className="font-medium text-lg">{reportData.total_movements.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">Performance Metrics</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-gray-600">Average Response Time:</span>
                        <span className="font-medium">{formatNumber(reportData.avg_response_time)} ms</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${reportData.avg_response_time < 80 ? 'bg-green-500' :
                              reportData.avg_response_time < 100 ? 'bg-yellow-500' : 'bg-red-500'
                            }`}
                          style={{ width: `${Math.min(reportData.avg_response_time, 150) / 1.5}%` }}
                        ></div>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        {reportData.avg_response_time < 80 ? 'Optimal' :
                          reportData.avg_response_time < 100 ? 'Normal' : 'Requires attention'}
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-gray-600">Battery Level:</span>
                        <span className="font-medium">{formatNumber(reportData.battery_avg_level)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${reportData.battery_avg_level > 70 ? 'bg-green-500' :
                              reportData.battery_avg_level > 40 ? 'bg-yellow-500' : 'bg-red-500'
                            }`}
                          style={{ width: `${reportData.battery_avg_level}%` }}
                        ></div>
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-gray-600">Signal Quality:</span>
                        <span className="font-medium">{formatNumber(reportData.signal_quality_avg * 100)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${reportData.signal_quality_avg > 0.8 ? 'bg-green-500' :
                              reportData.signal_quality_avg > 0.6 ? 'bg-yellow-500' : 'bg-red-500'
                            }`}
                          style={{ width: `${reportData.signal_quality_avg * 100}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="md:col-span-2">
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">Component Issues</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className={`p-4 rounded-lg ${reportData.actuator_issues > 0 ? 'bg-red-100 border border-red-300' : 'bg-green-100 border border-green-300'
                      }`}>
                      <div className="text-center">
                        <div className="text-2xl font-bold">{reportData.actuator_issues}</div>
                        <div className="text-sm">Actuator Issues</div>
                        <div className="text-xs mt-1">
                          {reportData.actuator_issues === 0 ? 'Operational' : 'Maintenance required'}
                        </div>
                      </div>
                    </div>
                    <div className={`p-4 rounded-lg ${reportData.sensor_issues > 0 ? 'bg-red-100 border border-red-300' : 'bg-green-100 border border-green-300'
                      }`}>
                      <div className="text-center">
                        <div className="text-2xl font-bold">{reportData.sensor_issues}</div>
                        <div className="text-sm">Sensor Issues</div>
                        <div className="text-xs mt-1">
                          {reportData.sensor_issues === 0 ? 'Calibrated' : 'Calibration needed'}
                        </div>
                      </div>
                    </div>
                    <div className={`p-4 rounded-lg ${reportData.battery_issues > 0 ? 'bg-red-100 border border-red-300' : 'bg-green-100 border border-green-300'
                      }`}>
                      <div className="text-center">
                        <div className="text-2xl font-bold">{reportData.battery_issues}</div>
                        <div className="text-sm">Battery Issues</div>
                        <div className="text-xs mt-1">
                          {reportData.battery_issues === 0 ? 'Healthy' : 'Battery check required'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReportPage;
