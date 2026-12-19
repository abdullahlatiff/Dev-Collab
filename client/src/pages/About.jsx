import { PageHeader } from '../components/ui';

export default function About() {
  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader title="About Dev-Collab" subtitle="Web Technologies semester project, Institute of Space Technology" />
      <div className="dc-card p-4 d-flex flex-column gap-3">
        <p className="mb-0">
          Dev-Collab helps developers, designers and creators rescue unfinished projects, meet collaborators, talk to each other and build together in shared workspaces.
        </p>
        <div>
          <h2 className="h6">Payments</h2>
          <p className="text-muted mb-0">
            The marketplace uses a <strong>simulated checkout</strong>. No real money moves and no card details are stored (only the last 4 digits, for the receipt). Use the test card 4242 4242 4242 4242 with any future expiry.
          </p>
        </div>
        <div>
          <h2 className="h6">Meetings</h2>
          <p className="text-muted mb-0">Workspace meetings use Google Meet links. Create a meeting in Google Meet and paste its link when scheduling.</p>
        </div>
        <div>
          <h2 className="h6">AI features</h2>
          <p className="text-muted mb-0">
            The Project Coach, Revival Plan, recommendations, Collaborator Match and the assistant run on Google Gemini from the server. If no API key is configured, a simpler built-in version is used.
          </p>
        </div>
        <div>
          <h2 className="h6">Built with</h2>
          <p className="text-muted mb-0">React, Bootstrap 5, Node.js, Express, MongoDB with GridFS, JWT in httpOnly cookies, bcrypt, Zod and the Gemini API.</p>
        </div>
      </div>
    </div>
  );
}
